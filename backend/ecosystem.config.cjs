module.exports = {
  apps: [
    {
      name: 'news-backend',
      script: 'src/index.js',
      instances: 1,
      autorestart: true,
      watch: false,
      env_production: {
        NODE_ENV: 'production',
        PORT: 3001,
      },
    },
  ],
};
