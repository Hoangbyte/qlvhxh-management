-- MANUAL ONLY: disposable QLVHXH database with baseline + task 2.3.3 script 10.
-- All event writes rolled back. Identity counters may advance.
-- Run outside any existing transaction. Review before execution.
USE [QLVHXH];
GO
SET NOCOUNT ON;
IF @@TRANCOUNT<>0 THROW 51000,'Do not run inside another transaction.',1;
DECLARE @u INT,@v INT;
SELECT @u=MIN(user_id),@v=MAX(user_id) FROM dbo.users WHERE is_active=1;
IF @u IS NULL OR @u=@v THROW 51000,'Need at least two active demo users.',1;
DECLARE @key VARCHAR(100)=CONCAT('T233:',CONVERT(VARCHAR(36),NEWID()));
BEGIN TRY
 BEGIN TRAN;
 -- 1 Same keyed event to same recipient is deduplicated.
 EXEC dbo.sp_notify @recipient_id=@u,@notif_type='SYSTEM',@title=N'T233 duplicate',@dedupe_key=@key;
 EXEC dbo.sp_notify @recipient_id=@u,@notif_type='SYSTEM',@title=N'T233 duplicate',@dedupe_key=@key;
 IF (SELECT COUNT(*) FROM dbo.notifications WHERE recipient_id=@u AND dedupe_key=@key)<>1
  THROW 51999,'FAIL: duplicate event not deduplicated.',1;
 -- 2 Same key to another recipient remains a separate notification.
 EXEC dbo.sp_notify @recipient_id=@v,@notif_type='SYSTEM',@title=N'T233 second user',@dedupe_key=@key;
 IF (SELECT COUNT(*) FROM dbo.notifications WHERE dedupe_key=@key)<>2
  THROW 51999,'FAIL: recipient isolation in dedupe key.',1;
 -- 3 Unkeyed generic events are not incorrectly collapsed.
 EXEC dbo.sp_notify @recipient_id=@u,@notif_type='SYSTEM',@title=N'T233 generic';
 EXEC dbo.sp_notify @recipient_id=@u,@notif_type='SYSTEM',@title=N'T233 generic';
 IF (SELECT COUNT(*) FROM dbo.notifications WHERE recipient_id=@u AND title=N'T233 generic')<>2
  THROW 51999,'FAIL: generic events collapsed.',1;
 -- 4 New writes start unread and timestamped.
 IF EXISTS(SELECT 1 FROM dbo.notifications WHERE dedupe_key=@key AND (is_read<>0 OR read_at IS NOT NULL OR created_at IS NULL))
  THROW 51999,'FAIL: notification default state.',1;
 -- 5 Audit records actor, role and timestamp without editing existing audit history.
 DECLARE @role INT=(SELECT MIN(role_id) FROM dbo.user_roles WHERE user_id=@u);
 DECLARE @detail NVARCHAR(MAX)=CONCAT(N'{"test_key":"',@key,N'"}');
 EXEC dbo.sp_write_audit @user_id=@u,@role_id=@role,@action='VIEW',@entity_type='DOCUMENT',@entity_id=NULL,@detail=@detail,@ip_address='127.0.0.1';
 IF NOT EXISTS(SELECT 1 FROM dbo.audit_logs WHERE user_id=@u AND active_role_id=@role AND detail=@detail AND created_at IS NOT NULL AND ip_address='127.0.0.1')
  THROW 51999,'FAIL: audit context missing.',1;
 ROLLBACK;
 IF EXISTS(SELECT 1 FROM dbo.notifications WHERE dedupe_key=@key)
  THROW 51999,'FAIL: event rows escaped caller transaction rollback.',1;
 IF EXISTS(SELECT 1 FROM dbo.audit_logs WHERE detail=@detail)
  THROW 51999,'FAIL: audit escaped caller transaction rollback.',1;
 PRINT 'Keyed dedupe, recipient isolation, generic events, unread defaults, audit context and rollback checks PASS';
END TRY
BEGIN CATCH
 IF @@TRANCOUNT>0 ROLLBACK;
 THROW;
END CATCH;
GO
-- Second manual test: replay the deadline generator; no duplicate keys after repeat.
BEGIN TRY
 BEGIN TRAN;
 DECLARE @today DATE=CAST(SYSDATETIME() AS DATE),@after_first INT,@after_second INT;
 EXEC dbo.sp_generate_deadline_notifications @today;
 SELECT @after_first=COUNT(*) FROM dbo.notifications WHERE notif_type IN ('TASK_OVERDUE','TASK_DUE_SOON');
 EXEC dbo.sp_generate_deadline_notifications @today;
 SELECT @after_second=COUNT(*) FROM dbo.notifications WHERE notif_type IN ('TASK_OVERDUE','TASK_DUE_SOON');
 IF @after_first<>@after_second THROW 51999,'FAIL: repeated deadline run added duplicates.',1;
 ROLLBACK;
 PRINT 'Deadline repeat check PASS. Positive creation needs at least one eligible demo task.';
END TRY
BEGIN CATCH
 IF @@TRANCOUNT>0 ROLLBACK;
 THROW;
END CATCH;
GO
