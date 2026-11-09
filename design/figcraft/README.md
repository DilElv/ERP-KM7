# FigCraft output

This folder is the only project path writable by the local FigCraft MCP server.

- Put reusable design source files here (`.figcraft`).
- Export generated previews/assets here when using the headless MCP server.
- The server may read `design/` and `erp-web/public/`, but cannot read or write
  the application source code through FigCraft automation.

To use another installed CLI release, set `FIGCRAFT_CLI` to its absolute
`figcraft-cli.exe` path before starting OpenCode.
