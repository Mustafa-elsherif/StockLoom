# Security

Use the private reporting option in the repository Security tab. Include the version and a minimal example using artificial data. Exclude credentials and private records. The latest stable version receives fixes.

The demo uses static assets and client-side processing. GitHub Pages serves the application. Keep private data out of repositories, issue threads and public demos. Review any agent client's data handling before connecting it. No payment credentials are collected here.

The receiving tool uses a fixed local file, a two-million-byte limit and a read-only file descriptor. A missing inventory selects the labeled demonstration. A malformed or linked inventory is rejected without returning a plan. Do not run this tool in an untrusted or shared writable directory. Read-only MCP annotations describe intent and do not restrict what an external client may do with returned data. The default receiving response has no SKU identifiers. The optional detail limit can reveal changed item IDs and allocated counts. Use only trusted clients authorized to see those records.

### Empty shelf study

The study reads one local history file of at most 200,000 bytes, 200 products and exactly 52 bounded weekly integers per product. It rejects duplicate codes, unsupported characters and extra columns. Generated CSV reports contain only predefined labels and aggregate integers. The **CSV template** always uses public sample records. No imported history is added to the HTML package or sent to the MCP server.

A weekly total may still identify a small shop or reveal sales patterns. Keep exported files private. Reset removes the active import from application state. Browser memory, disk downloads and extension access remain under the device owner's control. For sensitive reviews, use the self-contained copy on a trusted device. External credit links leave the application if followed.

### MCP stockout audit

The browser import and the server input are separate. The read-only audit uses public data by default even when a local file exists. Local mode requires operator opt-in via `STOCKLOOM_ALLOW_SHELF_FILE=1` and a tool call with `source` set to `local`. The MCP client cannot set the process environment or choose a path through these parameters. Anyone controlling a client with access to an enabled server can request summaries. Give that access only to trusted clients. Aggregate counts may expose individual activity for a very small catalog.

Only a fixed regular file named `shelf-history.csv` beside the server is accepted. If the local file is missing, too large, a symlink or malformed, the request fails. The operator opt-in is a boundary for remote tool calls, not a filesystem sandbox against someone with local code execution privileges.
