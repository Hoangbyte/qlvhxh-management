USE [QLVHXH];
GO
/* =====================================================================
   18_demo_snapshot.sql – Khôi phục dữ liệu mẫu bằng một nút (chế độ trình diễn)
   ---------------------------------------------------------------------
   Chạy SAU 16 (trước hoặc sau 17 đều được; nếu chạy sau 17 thì chạy lại 17 để cấp quyền).
   Ý tưởng:
     * sp_capture_demo_snapshot (DBA chạy) chép toàn bộ bảng nghiệp vụ hiện tại vào schema
       demo_snapshot, ghi ngày chụp. Cuối file này tự chụp một lần: chạy file ngay sau khi dựng
       CSDL + dữ liệu mẫu thì mốc chụp là "đầu kịch bản demo".
     * sp_reset_demo_data (Trưởng phòng bấm "Khôi phục dữ liệu mẫu"): xóa dữ liệu hiện tại rồi
       chép lại từ bản chụp, mọi cột ngày giờ được dời theo số ngày từ lúc chụp tới hôm nay
       nên các trạng thái hạn (quá hạn, sắp hạn...) giữ đúng như lúc dựng dữ liệu mẫu.
       Mọi phiên đăng nhập bị thu hồi (người dùng đăng nhập lại).
   Không đụng: calendar_days (lịch ngày làm việc), schema_migrations.
   Chỉ chạy khi system_settings.DEMO_MODE = 1. KHÔNG dùng trên CSDL có dữ liệu thật.
   ===================================================================== */
SET NOCOUNT ON;
GO
IF SCHEMA_ID('demo_snapshot') IS NULL EXEC (N'CREATE SCHEMA demo_snapshot AUTHORIZATION dbo;');
GO
IF OBJECT_ID('demo_snapshot.meta','U') IS NULL
    CREATE TABLE demo_snapshot.meta (
        id            INT NOT NULL CONSTRAINT PK_demo_snapshot_meta PRIMARY KEY CONSTRAINT CK_demo_snapshot_meta_one CHECK (id = 1),
        captured_at   DATETIME2(0) NOT NULL,
        captured_by   NVARCHAR(128) NOT NULL,
        table_count   INT NOT NULL
    );
GO

-- Danh sách bảng nghiệp vụ được chụp / khôi phục
CREATE OR ALTER FUNCTION dbo.fn_demo_tables ()
RETURNS TABLE
AS
RETURN
    SELECT t.object_id, t.name
    FROM sys.tables t
    WHERE t.schema_id = SCHEMA_ID('dbo') AND t.is_ms_shipped = 0
      AND t.name NOT IN ('calendar_days', 'schema_migrations');
GO

CREATE OR ALTER PROCEDURE dbo.sp_capture_demo_snapshot
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @sql NVARCHAR(MAX) = N'', @n INT;
    -- bỏ bản chụp cũ
    SELECT @sql = @sql + N'DROP TABLE demo_snapshot.' + QUOTENAME(t.name) + N';' + CHAR(10)
    FROM sys.tables t WHERE t.schema_id = SCHEMA_ID('demo_snapshot') AND t.name <> 'meta';
    EXEC sys.sp_executesql @sql;
    SET @sql = N'';
    SELECT @sql = @sql + N'SELECT * INTO demo_snapshot.' + QUOTENAME(name) + N' FROM dbo.' + QUOTENAME(name) + N';' + CHAR(10)
    FROM dbo.fn_demo_tables();
    EXEC sys.sp_executesql @sql;
    SELECT @n = COUNT(*) FROM dbo.fn_demo_tables();
    MERGE demo_snapshot.meta AS m
    USING (SELECT 1 AS id) s ON m.id = s.id
    WHEN MATCHED THEN UPDATE SET captured_at = SYSDATETIME(), captured_by = SUSER_SNAME(), table_count = @n
    WHEN NOT MATCHED THEN INSERT (id, captured_at, captured_by, table_count) VALUES (1, SYSDATETIME(), SUSER_SNAME(), @n);
    PRINT CONCAT(N'Đã chụp ', @n, N' bảng vào schema demo_snapshot.');
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_demo_snapshot_info
    @user_id  INT,
    @role_id  INT
AS
BEGIN
    SET NOCOUNT ON;
    IF dbo.fn_has_permission(@user_id, @role_id, 'F26_ACCOUNT_ADMIN', 'D') = 0
        THROW 50403, N'Vai trò hiện tại không được khôi phục dữ liệu mẫu.', 1;
    SELECT m.captured_at, m.table_count,
           DATEDIFF(DAY, CAST(m.captured_at AS DATE), CAST(SYSDATETIME() AS DATE)) AS days_since_capture,
           CAST(CASE WHEN (SELECT setting_value FROM dbo.system_settings WHERE setting_key = 'DEMO_MODE') = N'1'
                     THEN 1 ELSE 0 END AS BIT) AS demo_mode
    FROM demo_snapshot.meta m WHERE m.id = 1;
END;
GO

-- Khôi phục. EXECUTE AS OWNER: thủ tục chạy với quyền chủ sở hữu (dbo) để tắt ràng buộc, trigger,
-- bật IDENTITY_INSERT; tài khoản ứng dụng chỉ cần quyền EXECUTE thủ tục này.
CREATE OR ALTER PROCEDURE dbo.sp_reset_demo_data
    @user_id     INT,
    @role_id     INT,
    @ip_address  VARCHAR(45) = NULL,
    @quiet       BIT = 0              -- 1 = không trả bảng tóm tắt (dùng trong kiểm thử)
WITH EXECUTE AS OWNER
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @start DATETIME2(3) = SYSDATETIME(), @shift INT, @captured DATETIME2(0);
    IF dbo.fn_has_permission(@user_id, @role_id, 'F26_ACCOUNT_ADMIN', 'D') = 0
        THROW 50403, N'Vai trò hiện tại không được khôi phục dữ liệu mẫu.', 1;
    IF ISNULL((SELECT setting_value FROM dbo.system_settings WHERE setting_key = 'DEMO_MODE'), N'0') <> N'1'
        THROW 50403, N'Chỉ khôi phục dữ liệu mẫu khi bật chế độ trình diễn (DEMO_MODE = 1).', 1;
    SELECT @captured = captured_at FROM demo_snapshot.meta WHERE id = 1;
    IF @captured IS NULL
        THROW 50409, N'Chưa có bản chụp dữ liệu mẫu (chạy 18_demo_snapshot.sql).', 1;
    SET @shift = DATEDIFF(DAY, CAST(@captured AS DATE), CAST(SYSDATETIME() AS DATE));

    DECLARE @tables TABLE (object_id INT PRIMARY KEY, name SYSNAME, has_identity BIT, in_snapshot BIT);
    INSERT INTO @tables
    SELECT t.object_id, t.name,
           CAST(OBJECTPROPERTY(t.object_id, 'TableHasIdentity') AS BIT),
           CAST(CASE WHEN OBJECT_ID('demo_snapshot.' + QUOTENAME(t.name)) IS NULL THEN 0 ELSE 1 END AS BIT)
    FROM dbo.fn_demo_tables() t;

    DECLARE @off NVARCHAR(MAX) = N'', @del NVARCHAR(MAX) = N'', @ins NVARCHAR(MAX) = N'', @on NVARCHAR(MAX) = N'';
    SELECT @off = @off + N'ALTER TABLE dbo.' + QUOTENAME(name) + N' NOCHECK CONSTRAINT ALL; DISABLE TRIGGER ALL ON dbo.' + QUOTENAME(name) + N';' + CHAR(10),
           @del = @del + N'DELETE FROM dbo.' + QUOTENAME(name) + N';' + CHAR(10),
           @on  = @on  + N'ENABLE TRIGGER ALL ON dbo.' + QUOTENAME(name) + N'; ALTER TABLE dbo.' + QUOTENAME(name) + N' WITH CHECK CHECK CONSTRAINT ALL;' + CHAR(10)
    FROM @tables;

    -- Câu INSERT cho từng bảng: bỏ cột tính toán và rowversion; cột ngày giờ dời @shift ngày
    DECLARE @name SYSNAME, @oid INT, @ident BIT, @cols NVARCHAR(MAX), @vals NVARCHAR(MAX);
    DECLARE tc CURSOR LOCAL FAST_FORWARD FOR SELECT object_id, name, has_identity FROM @tables WHERE in_snapshot = 1;
    OPEN tc; FETCH NEXT FROM tc INTO @oid, @name, @ident;
    WHILE @@FETCH_STATUS = 0
    BEGIN
        SELECT @cols = STRING_AGG(CAST(QUOTENAME(c.name) AS NVARCHAR(MAX)), N', ') WITHIN GROUP (ORDER BY c.column_id),
               @vals = STRING_AGG(CAST(CASE WHEN ty.name IN ('date','datetime','datetime2','smalldatetime','datetimeoffset')
                                            THEN N'DATEADD(DAY, @shift, s.' + QUOTENAME(c.name) + N')'
                                            ELSE N's.' + QUOTENAME(c.name) END AS NVARCHAR(MAX)), N', ')
                      WITHIN GROUP (ORDER BY c.column_id)
        FROM sys.columns c
        JOIN sys.types ty ON ty.user_type_id = c.user_type_id
        WHERE c.object_id = @oid AND c.is_computed = 0 AND ty.name NOT IN ('timestamp','rowversion')
          AND COL_LENGTH('demo_snapshot.' + QUOTENAME(@name), c.name) IS NOT NULL;
        SET @ins = @ins
            + CASE WHEN @ident = 1 THEN N'SET IDENTITY_INSERT dbo.' + QUOTENAME(@name) + N' ON;' + CHAR(10) ELSE N'' END
            + N'INSERT INTO dbo.' + QUOTENAME(@name) + N' (' + @cols + N') SELECT ' + @vals
            + N' FROM demo_snapshot.' + QUOTENAME(@name) + N' s;' + CHAR(10)
            + CASE WHEN @ident = 1 THEN N'SET IDENTITY_INSERT dbo.' + QUOTENAME(@name) + N' OFF;' + CHAR(10)
                   + N'DECLARE @m_' + CAST(@oid AS NVARCHAR(20)) + N' BIGINT = ISNULL((SELECT MAX(CAST(' + (SELECT QUOTENAME(name) FROM sys.identity_columns WHERE object_id = @oid) + N' AS BIGINT)) FROM dbo.' + QUOTENAME(@name) + N'), 0);' + CHAR(10)
                   + N'IF IDENT_CURRENT(''dbo.' + QUOTENAME(@name) + N''') > @m_' + CAST(@oid AS NVARCHAR(20))
                   + N' DBCC CHECKIDENT (''dbo.' + QUOTENAME(@name) + N''', RESEED, @m_' + CAST(@oid AS NVARCHAR(20)) + N') WITH NO_INFOMSGS;' + CHAR(10)
                   ELSE N'' END;
        FETCH NEXT FROM tc INTO @oid, @name, @ident;
    END;
    CLOSE tc; DEALLOCATE tc;

    BEGIN TRY
        BEGIN TRAN;
        EXEC sys.sp_executesql @off;
        EXEC sys.sp_executesql @del;
        EXEC sys.sp_executesql @ins, N'@shift INT', @shift = @shift;
        -- phiên đăng nhập không khôi phục: mọi người đăng nhập lại
        DELETE FROM dbo.user_sessions;
        EXEC sys.sp_executesql @on;
        DECLARE @actor INT = CASE WHEN EXISTS (SELECT 1 FROM dbo.users WHERE user_id = @user_id) THEN @user_id END;
        DECLARE @actor_role INT = CASE WHEN @actor IS NOT NULL AND EXISTS (SELECT 1 FROM dbo.roles WHERE role_id = @role_id) THEN @role_id END;
        DECLARE @detail NVARCHAR(MAX) = (SELECT @shift AS shift_days, @captured AS snapshot_at FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.sp_write_audit @actor, @actor_role, 'DEMO_RESET', NULL, NULL, @detail, @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;

    IF @quiet = 1 RETURN;
    SELECT DATEDIFF(MILLISECOND, @start, SYSDATETIME()) AS duration_ms, @shift AS shift_days, @captured AS snapshot_at,
           (SELECT COUNT(*) FROM dbo.tasks WHERE status NOT IN ('DONE','CANCELLED')) AS open_tasks,
           (SELECT COUNT(*) FROM dbo.v_task_deadline WHERE deadline_state = 'OVERDUE') AS overdue_tasks,
           (SELECT COUNT(*) FROM dbo.v_task_deadline WHERE deadline_state = 'DUE_SOON') AS due_soon_tasks,
           (SELECT COUNT(*) FROM dbo.documents) AS documents,
           (SELECT COUNT(*) FROM dbo.users) AS users;
END;
GO

-- Chụp mốc dữ liệu mẫu ngay bây giờ
EXEC dbo.sp_capture_demo_snapshot;
GO
IF NOT EXISTS (SELECT 1 FROM dbo.schema_migrations WHERE version = '18_demo_snapshot')
    INSERT INTO dbo.schema_migrations (version, description)
    VALUES ('18_demo_snapshot', N'Bản chụp dữ liệu mẫu + Khôi phục dữ liệu mẫu (sp_reset_demo_data)');
GO
PRINT N'18_demo_snapshot: OK';
GO
