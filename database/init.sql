-- Create database (run as login with CREATE DATABASE rights; adjust path for your instance)
IF DB_ID(N'AppDb') IS NULL
BEGIN
  CREATE DATABASE AppDb;
END
GO

USE AppDb;
GO

IF OBJECT_ID(N'dbo.Items', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.Items (
    Id INT IDENTITY(1, 1) NOT NULL PRIMARY KEY,
    Name NVARCHAR(200) NOT NULL,
    CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Items_CreatedAt DEFAULT (SYSUTCDATETIME())
  );
END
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

IF OBJECT_ID(N'dbo.News', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.News (
    Id INT IDENTITY(1, 1) NOT NULL PRIMARY KEY,
    Title NVARCHAR(500) NOT NULL,
    Summary NVARCHAR(1000) NULL,
    Body NVARCHAR(MAX) NULL,
    ImageUrl1 NVARCHAR(2000) NULL,
    ImageUrl2 NVARCHAR(2000) NULL,
    ImageUrl3 NVARCHAR(2000) NULL,
    ImageUrl4 NVARCHAR(2000) NULL,
    ImageUrl5 NVARCHAR(2000) NULL,
    PublishedAt DATETIME2(3) NOT NULL CONSTRAINT DF_News_PublishedAt DEFAULT (SYSUTCDATETIME())
  );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.News') AND name = N'YoutubeUrl')
BEGIN
  ALTER TABLE dbo.News ADD YoutubeUrl NVARCHAR(500) NULL;
END
GO

IF OBJECT_ID(N'dbo.Users', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.Users (
    Id INT IDENTITY(1, 1) NOT NULL PRIMARY KEY,
    Username NVARCHAR(100) NOT NULL UNIQUE,
    FullName NVARCHAR(200) NULL,
    PasswordHash NVARCHAR(200) NOT NULL,
    Role NVARCHAR(20) NOT NULL CONSTRAINT DF_Users_Role DEFAULT (N'editor'),
    IsActive BIT NOT NULL CONSTRAINT DF_Users_IsActive DEFAULT (1),
    CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Users_CreatedAt DEFAULT (SYSUTCDATETIME())
  );
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.News)
BEGIN
  INSERT INTO dbo.News (Title, Summary, Body, ImageUrl1, ImageUrl2, ImageUrl3, ImageUrl4, ImageUrl5)
  VALUES (
    N'الصفحة الرئيسية للأخبار',
    N'عرض يصل إلى خمس صور لكل خبر، مع عنوان ومقدّم ونص كامل.',
    N'يمكنك تعديل هذا المحتوى من SQL Server أو عبر واجهة برمجية لاحقاً. الصور أدناه روابط تجريبية يمكن استبدالها بروابط ملفاتكم.',
    N'https://picsum.photos/seed/n1/960/640',
    N'https://picsum.photos/seed/n2/960/640',
    N'https://picsum.photos/seed/n3/960/640',
    N'https://picsum.photos/seed/n4/960/640',
    N'https://picsum.photos/seed/n5/960/640'
  );
END
GO
