-- Task 2.3.3. Manual review/integration only; never run automatically.
-- Baseline: Sprint 1 procedures. Compatible with 2.1.2 and 2.2.4 overlays.
-- Replaces only notification writers; does not replace approval/issue business procedures.
USE [QLVHXH];
GO
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET XACT_ABORT ON;
IF OBJECT_ID('dbo.approval_requests','U') IS NULL
 OR OBJECT_ID('dbo.fn_task_deadline','IF') IS NULL
 OR NOT EXISTS(SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID('dbo.notifications') AND name='UX_notifications_dedupe' AND is_unique=1)
 THROW 51000, 'Missing baseline objects or notification unique dedupe index.', 1;

BEGIN TRY
 BEGIN TRANSACTION;
 EXEC sys.sp_executesql N'CREATE OR ALTER PROCEDURE dbo.sp_notify
    @recipient_id INT,
    @notif_type VARCHAR(25),
    @title NVARCHAR(200),
    @message NVARCHAR(1000) = NULL,
    @entity_type VARCHAR(12) = NULL,
    @entity_id INT = NULL,
    @dedupe_key VARCHAR(100) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @event_key VARCHAR(100)=@dedupe_key;
    DECLARE @approval_id INT;
    -- Stable event identity, NOT just document ID for events that may recur.
    IF @event_key IS NULL
    BEGIN
        IF @entity_type=''TASK'' AND @notif_type IN (''TASK_ASSIGNED'',''TASK_UPDATED'') AND @entity_id IS NOT NULL
            SET @event_key=CONCAT(@notif_type,'':TASK:'',@entity_id);
        ELSE IF @entity_type=''APPROVAL'' AND @notif_type=''APPROVAL_PENDING'' AND @entity_id IS NOT NULL
            SET @event_key=CONCAT(''APPROVAL_PENDING:APPROVAL:'',@entity_id);
        ELSE IF @entity_type=''EXTENSION'' AND @notif_type IN (''EXTENSION_REQUESTED'',''EXTENSION_DECIDED'') AND @entity_id IS NOT NULL
            SET @event_key=CONCAT(@notif_type,'':EXTENSION:'',@entity_id);
        ELSE IF @entity_type=''DOCUMENT'' AND @notif_type IN (''DOC_RETURNED'',''APPROVAL_DONE'') AND @entity_id IS NOT NULL
        BEGIN
            SELECT @approval_id=MAX(approval_id) FROM dbo.approval_requests
            WHERE document_id=@entity_id
              AND status=CASE WHEN @notif_type=''DOC_RETURNED'' THEN ''RETURNED'' ELSE ''APPROVED'' END;
            IF @approval_id IS NOT NULL SET @event_key=CONCAT(@notif_type,'':APPROVAL:'',@approval_id);
        END
        ELSE IF @entity_type=''DOCUMENT'' AND @notif_type=''DOC_ISSUED'' AND @entity_id IS NOT NULL
            SET @event_key=CONCAT(''DOC_ISSUED:DOCUMENT:'',@entity_id);
    END;
    -- Non-keyed SYSTEM/DOC_HANDLING/etc. events preserve baseline semantics.
    -- TASK_UPDATED baseline means completion only; future repeated progress events
    -- must supply a key including update_id rather than relying on task_id.
    DECLARE @recipients TABLE(user_id INT PRIMARY KEY);
    INSERT INTO @recipients VALUES(@recipient_id);
    IF @notif_type=''APPROVAL_PENDING'' AND @entity_type=''APPROVAL''
    BEGIN
        INSERT INTO @recipients(user_id)
        SELECT DISTINCT delegation.to_user_id
        FROM dbo.approval_requests approval
        JOIN dbo.documents document ON document.document_id=approval.document_id
        JOIN dbo.delegations delegation ON delegation.from_user_id=approval.approver_id
        JOIN dbo.users recipient ON recipient.user_id=delegation.to_user_id AND recipient.is_active=1
        WHERE approval.approval_id=@entity_id AND approval.status=''PENDING''
          AND approval.approver_id=@recipient_id
          AND delegation.is_active=1 AND delegation.revoked_at IS NULL
          AND delegation.can_sign=1
          AND SYSDATETIME()>=delegation.valid_from AND SYSDATETIME()<delegation.valid_to
          AND recipient.user_id NOT IN (approval.submitted_by,document.created_by)
          AND NOT EXISTS(SELECT 1 FROM @recipients r WHERE r.user_id=recipient.user_id);
    END;
    -- Key-range locks plus UX_notifications_dedupe protect concurrent same-event sends.
    -- All inserts remain inside the caller''s business transaction when one exists.
    BEGIN TRY
        BEGIN TRANSACTION;
        IF @event_key IS NULL
            INSERT INTO dbo.notifications(recipient_id,notif_type,title,message,entity_type,entity_id,dedupe_key)
            SELECT user_id,@notif_type,@title,@message,@entity_type,@entity_id,NULL FROM @recipients;
        ELSE
            INSERT INTO dbo.notifications(recipient_id,notif_type,title,message,entity_type,entity_id,dedupe_key)
            SELECT r.user_id,@notif_type,@title,@message,@entity_type,@entity_id,@event_key
            FROM @recipients r
            WHERE NOT EXISTS(
                SELECT 1 FROM dbo.notifications n WITH (UPDLOCK,HOLDLOCK)
                WHERE n.recipient_id=r.user_id AND n.dedupe_key=@event_key);
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT>0 ROLLBACK;
        THROW;
    END CATCH;
END;';
 EXEC sys.sp_executesql N'CREATE OR ALTER PROCEDURE dbo.sp_generate_deadline_notifications
    @today DATE = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    IF @today IS NULL SET @today=CAST(SYSDATETIME() AS DATE);
    DECLARE @d VARCHAR(10)=CONVERT(VARCHAR(10),@today,23),@created INT;
    BEGIN TRY
        BEGIN TRANSACTION;
        INSERT INTO dbo.notifications(recipient_id,notif_type,title,message,entity_type,entity_id,dedupe_key)
        SELECT td.assignee_id,
            CASE td.deadline_state WHEN ''OVERDUE'' THEN ''TASK_OVERDUE'' ELSE ''TASK_DUE_SOON'' END,
            CASE td.deadline_state WHEN ''OVERDUE'' THEN N''Nhiệm vụ đã quá hạn'' ELSE N''Nhiệm vụ sắp đến hạn'' END,
            CONCAT(td.task_code,N'' – '',td.title,N'' (hạn '',CONVERT(NVARCHAR(10),td.due_date,103),N'')''),
            ''TASK'',td.task_id,CONCAT(td.deadline_state,'':TASK:'',td.task_id,'':'',@d)
        FROM dbo.fn_task_deadline(@today) td
        WHERE td.deadline_state IN (''OVERDUE'',''DUE_SOON'')
          AND NOT EXISTS(
              SELECT 1 FROM dbo.notifications n WITH (UPDLOCK,HOLDLOCK)
              WHERE n.recipient_id=td.assignee_id
                AND n.dedupe_key=CONCAT(td.deadline_state,'':TASK:'',td.task_id,'':'',@d));
        SET @created=@@ROWCOUNT;
        COMMIT;
        SELECT @created AS notifications_created;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT>0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO';
 COMMIT;
END TRY
BEGIN CATCH
 IF XACT_STATE()<>0 ROLLBACK;
 THROW;
END CATCH;
GO
