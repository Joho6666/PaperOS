#!/usr/bin/env node
// PaperOS MCP server over stdio. Register this file in any MCP-capable agent harness.
import { serveStdio } from '../lib/mcp.mjs';

serveStdio();
