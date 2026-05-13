USE AppDb;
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

IF NOT EXISTS (SELECT 1 FROM dbo.News)
BEGIN
  INSERT INTO dbo.News (Title, Summary, Body, ImageUrl1, ImageUrl2, ImageUrl3, ImageUrl4, ImageUrl5)
  VALUES (
    N'الصفحة الرئيسية للأخبار',
    N'عرض يصل إلى خمس صور لكل خبر، مع عنوان ومقدّم ونص كامل.',
    N'يمكنك تعديل هذا المحتوى من SQL Server أو عبر واجهة برمجية لاحقاً.',
    N'https://picsum.photos/seed/n1/960/640',
    N'https://picsum.photos/seed/n2/960/640',
    N'https://picsum.photos/seed/n3/960/640',
    N'https://picsum.photos/seed/n4/960/640',
    N'https://picsum.photos/seed/n5/960/640'
  );
END
GO
