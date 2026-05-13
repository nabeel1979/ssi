-- تشغيله في SSMS متصلاً كمسؤول (Windows أو sa)
-- 1) غيّر كلمة المرور في السطرين CREATE LOGIN و ALTER LOGIN
-- 2) في backend\.env ضع: DB_USER=AppWeb و DB_PASSWORD=نفس_الكلمة

USE master;
GO

IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = N'AppWeb')
BEGIN
  CREATE LOGIN AppWeb WITH PASSWORD = N'ChangeThis_Strong_Pass_123!',
    CHECK_POLICY = ON,
    CHECK_EXPIRATION = OFF;
END
ELSE
BEGIN
  ALTER LOGIN AppWeb WITH PASSWORD = N'ChangeThis_Strong_Pass_123!';
END
GO

USE AppDb;
GO

IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'AppWeb')
BEGIN
  CREATE USER AppWeb FOR LOGIN AppWeb;
END
GO

ALTER ROLE db_datareader ADD MEMBER AppWeb;
ALTER ROLE db_datawriter ADD MEMBER AppWeb;
ALTER ROLE db_ddladmin ADD MEMBER AppWeb;
GO
