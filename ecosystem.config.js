module.exports = {
  apps: [
    {
      name: 'myexam-server',
      script: 'src/server.js',
      instances: 1, // WAJIB 1: sweeper auto-submit berjalan in-process
      exec_mode: 'fork',
      autorestart: true,
      max_restarts: 10,
      max_memory_restart: '512M',
      env: { NODE_ENV: 'production' },
      out_file: 'logs/out.log',
      error_file: 'logs/error.log',
      merge_logs: true,
      time: true,
    },
  ],
};
