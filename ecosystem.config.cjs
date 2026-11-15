// PM2 — Portal Conexão na Cidade (produção)
// Uso: pm2 start ecosystem.config.cjs && pm2 save
module.exports = {
  apps: [
    {
      name: "portal-conexao",
      script: "node_modules/next/dist/bin/next",
      args: "start -H 127.0.0.1 -p 3250",
      cwd: __dirname,
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      max_memory_restart: "1G",
      env: {
        NODE_ENV: "production",
        TZ: "America/Sao_Paulo",
      },
      out_file: "/opt/conexao/logs/portal-conexao-out.log",
      error_file: "/opt/conexao/logs/portal-conexao-err.log",
      merge_logs: true,
      time: true,
    },
  ],
};
