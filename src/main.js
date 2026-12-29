#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { createServer } from './server.js'

try {
  const server = createServer(process.env.CONTIVER_API_KEY, process.env.CONTIVER_MODE)
  await server.connect(new StdioServerTransport())
} catch {
  console.error('Contiver MCP: skontrolujte CONTIVER_API_KEY a CONTIVER_MODE (read, test, live).')
  process.exitCode = 1
}
