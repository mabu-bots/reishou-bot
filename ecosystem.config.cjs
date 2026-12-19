// ------------------------------------------------------------
// pm2 ecosystem file for reishou-bot.
// Start with: pm2 start ecosystem.config.cjs
// .env は Node の --env-file で読み込む (npm start と同じ方式)。
// 秘密情報は .env (gitignore 済み) にだけ置き、このファイルには書かない。
// ------------------------------------------------------------
module.exports = {
  apps: [
    {
      name: "reishou-bot",
      script: "dist/src/index.js",
      cwd: __dirname,
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      max_memory_restart: "200M",
      kill_timeout: 5000,
      node_args: "--env-file=.env",
      env: {
        NODE_ENV: "production",
      },
    },
  ],
};
