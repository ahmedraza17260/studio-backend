module.exports = {
  apps: [
    {
      name: "studio-backend",
      script: "src/server.js",
      interpreter: "node",
      env: {
        NODE_ENV: "production",
      },
      watch: false,
      instances: 1,
      autorestart: true,
      max_restarts: 10,
      restart_delay: 5000
    }
  ]
};
