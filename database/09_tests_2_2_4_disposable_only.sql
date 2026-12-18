-- MANUAL ONLY, DISPOSABLE TEST DATABASE NAMED QLVHXH ONLY.
-- Prerequisites: 01 -> 02 -> 03 -> Dang's migration 05 -> task 2.2.4 overlay 08.
-- Each case creates its own rows and rolls back. Identity counters can advance.
-- Procedures may roll back the enclosing transaction on rejected operations.
-- Do not run inside another transaction. No script in this package runs automatically.
USE [QLVHXH];
GO
SET NOCOUNT ON;
IF @@TRANCOUNT<>0 THROW 51000,'Run tests without an existing transaction.',1;
IF OBJECT_ID('dbo.sp_assign_outgoing_number','P') IS NULL
 OR COL_LENGTH('dbo.documents','managing_org_id') IS NULL
 THROW 51000,'Missing Sprint 2 migration.',1;
DECLARE @pct int,@tp int,@author int,@nv int,@other int,
        @rpct int,@rtp int,@rauthor int,@rnv int,@rother int;
SELECT TOP(1) @pct=u.user_id,@rpct=r.role_id FROM dbo.users u JOIN dbo.user_roles ur ON ur.user_id=u.user_id JOIN dbo.roles r ON r.role_id=ur.role_id WHERE r.code='PCT' AND u.is_active=1 ORDER BY u.user_id;
SELECT TOP(1) @tp=u.user_id,@rtp=r.role_id FROM dbo.users u JOIN dbo.user_roles ur ON ur.user_id=u.user_id JOIN dbo.roles r ON r.role_id=ur.role_id WHERE r.code='TP' AND u.is_active=1 ORDER BY u.user_id;
SELECT TOP(1) @author=u.user_id,@rauthor=r.role_id FROM dbo.users u JOIN dbo.user_roles ur ON ur.user_id=u.user_id JOIN dbo.roles r ON r.role_id=ur.role_id WHERE r.code='CV_GD' AND u.is_active=1 ORDER BY u.user_id;
SELECT TOP(1) @nv=u.user_id,@rnv=r.role_id FROM dbo.users u JOIN dbo.user_roles ur ON ur.user_id=u.user_id JOIN dbo.roles r ON r.role_id=ur.role_id WHERE r.code='CV_NV' AND u.is_active=1 ORDER BY u.user_id;
SELECT TOP(1) @other=u.user_id,@rother=r.role_id FROM dbo.users u JOIN dbo.user_roles ur ON ur.user_id=u.user_id JOIN dbo.roles r ON r.role_id=ur.role_id WHERE r.code='CV_YT' AND u.is_active=1 ORDER BY u.user_id;
IF @pct IS NULL OR @tp IS NULL OR @author IS NULL OR @nv IS NULL OR @other IS NULL
 THROW 51000,'Missing active demo users for required roles.',1;
DECLARE @field int=(SELECT MIN(field_id) FROM dbo.fields),@type int=(SELECT MIN(doc_type_id) FROM dbo.document_types);
DECLARE @cases TABLE (id int, title nvarchar(120), expected int);
INSERT INTO @cases VALUES
(1,N'Unassigned leader cannot see unpublished outgoing document',0),
(2,N'Creator can see own unpublished outgoing document',0),
(3,N'Assigned approver approves current version',0),
(4,N'Specialist cannot approve via direct procedure call',50403),
(5,N'Creator cannot approve own submission',50403),
(6,N'Stale submitted version is rejected',50409),
(7,N'Leader without explicit VT assignment cannot issue',50403),
(8,N'CV_NV with F16 can issue an approved outgoing document',0),
(9,N'Repeated issue is rejected',50409),
(10,N'Return requires nonempty reason',50400);
DECLARE @results TABLE(id int,title nvarchar(120),result varchar(10),actual int,detail nvarchar(2048));
DECLARE @case int=1,@expected int,@title nvarchar(120),@caught int,@message nvarchar(2048),
 @doc int,@ver int,@approval int,@creator int,@actor int,@role int,@number int;
WHILE @case<=10
BEGIN
 SELECT @expected=expected,@title=title FROM @cases WHERE id=@case;
 SET @caught=0; SET @message=NULL;
 BEGIN TRY
  BEGIN TRANSACTION;
  SET @creator=CASE WHEN @case=5 THEN @pct ELSE @author END;
  INSERT INTO dbo.documents(direction,doc_type_id,summary,field_id,status,created_by,current_version_no)
  VALUES('OUT',@type,CONCAT(N'Task 224 disposable case ',@case),@field,
   CASE WHEN @case IN(7,8,9) THEN 'APPROVED' ELSE 'PENDING_APPROVAL' END,@creator,CASE WHEN @case=6 THEN 2 ELSE 1 END);
  SET @doc=SCOPE_IDENTITY();
  INSERT INTO dbo.document_versions(document_id,version_no,created_by) VALUES(@doc,1,@creator);
  SET @ver=SCOPE_IDENTITY();
  IF @case=6 INSERT INTO dbo.document_versions(document_id,version_no,created_by) VALUES(@doc,2,@creator);
  INSERT INTO dbo.approval_requests(document_id,version_id,submitted_by,approver_id)
  VALUES(@doc,@ver,@creator,@pct);
  SET @approval=SCOPE_IDENTITY();
  IF @case=1 AND EXISTS(SELECT 1 FROM dbo.fn_visible_documents(@tp,@rtp) WHERE document_id=@doc)
   THROW 51999,'Unassigned leader unexpectedly sees outgoing document.',1;
  IF @case=2 AND NOT EXISTS(SELECT 1 FROM dbo.fn_visible_documents(@creator,@rauthor) WHERE document_id=@doc)
   THROW 51999,'Creator cannot see own outgoing document.',1;
  IF @case IN(3,4,5,6,10)
  BEGIN
   SET @actor=CASE WHEN @case=4 THEN @other ELSE @pct END;
   SET @role=CASE WHEN @case=4 THEN @rother ELSE @rpct END;
   IF @case=10
    EXEC dbo.sp_decide_approval @actor,@role,@approval,'RETURN',NULL,NULL;
   ELSE
    EXEC dbo.sp_decide_approval @actor,@role,@approval,'APPROVE',NULL,NULL;
   IF @case=3 AND NOT EXISTS(SELECT 1 FROM dbo.documents WHERE document_id=@doc AND status='APPROVED' AND signed_by=@pct)
    THROW 51999,'Approval result not persisted in test transaction.',1;
  END;
  IF @case IN(7,8,9)
  BEGIN
   SET @actor=CASE WHEN @case=7 THEN @pct ELSE @nv END;
   SET @role=CASE WHEN @case=7 THEN @rpct ELSE @rnv END;
   EXEC dbo.sp_issue_document @user_id=@actor,@role_id=@role,@document_id=@doc,@book_id=NULL,@book_number=@number OUTPUT;
   IF @case=8 AND NOT EXISTS(SELECT 1 FROM dbo.documents WHERE document_id=@doc AND status='ISSUED' AND book_number=@number AND issued_by=@nv)
    THROW 51999,'Issue result not persisted in test transaction.',1;
   IF @case=9 EXEC dbo.sp_issue_document @user_id=@actor,@role_id=@role,@document_id=@doc,@book_id=NULL,@book_number=@number OUTPUT;
  END;
  IF @@TRANCOUNT>0 ROLLBACK;
 END TRY
 BEGIN CATCH
  SET @caught=ERROR_NUMBER();SET @message=ERROR_MESSAGE();
  IF @@TRANCOUNT>0 ROLLBACK;
 END CATCH;
 INSERT INTO @results VALUES(@case,@title,CASE WHEN @caught=@expected THEN 'PASS' ELSE 'FAIL' END,@caught,@message);
 SET @case+=1;
END;
SELECT * FROM @results ORDER BY id;
IF EXISTS(SELECT 1 FROM @results WHERE result='FAIL') THROW 51999,'Task 2.2.4 test failure. Inspect result rows.',1;
PRINT '10/10 SQL acceptance cases PASS';
GO
