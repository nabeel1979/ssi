-- تشغيله مرة واحدة على قاعدة AppDb الموجودة لإضافة جدول جهات الاتصال
USE AppDb;
GO

IF OBJECT_ID(N'dbo.Contacts', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.Contacts (
    Id INT IDENTITY(1, 1) NOT NULL PRIMARY KEY,
    Email NVARCHAR(320) NOT NULL,
    Phone NVARCHAR(50) NOT NULL,
    CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Contacts_CreatedAt DEFAULT (SYSUTCDATETIME())
  );
END
GO
