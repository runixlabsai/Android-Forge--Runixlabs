#!/usr/bin/env node
/**
 * Automated contract tests for Runix Forge Android Automation API.
 * Usage: BASE_URL=http://127.0.0.1:3000 npm run test:automation
 */
import assert from "node:assert/strict";

const BASE_URL = (process.env.BASE_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");
const AUTH_TOKEN = process.env.RUNIX_AUTOMATION_TOKEN || "";

function authHeaders(extra = {}) {
  return {
    "Content-Type": "application/json",
    "X-Runix-Source": "contract_test",
    ...(AUTH_TOKEN ? { Authorization: `Bearer ${AUTH_TOKEN}` } : {}),
    ...extra,
  };
}

async function run() {
  console.log(`Testing Runix Forge Automation API at ${BASE_URL}`);

  const manifestRes = await fetch(`${BASE_URL}/api/automation/dispatch`);
  assert.equal(manifestRes.status, 200);
  const manifest = await manifestRes.json();
  assert.equal(manifest.service, "runix-forge-android-automation-bridge");
  assert.equal(manifest.idempotencySupported, true);
  assert.ok(manifest.exports.includes("termux_agent_sh"));

  const testKey = `contract_${Date.now()}`;
  const probeRes = await fetch(`${BASE_URL}/api/automation/dispatch`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      action: "health_probe",
      idempotencyKey: testKey,
      source: "contract_test",
      payload: { device: "ci-runner" },
    }),
  });
  assert.equal(probeRes.status, 200);
  const probe = await probeRes.json();
  assert.equal(probe.ok, true);
  assert.equal(probe.exitCode, 0);
  assert.equal(probe.deduplicated, false);

  const dupRes = await fetch(`${BASE_URL}/api/automation/dispatch`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      action: "health_probe",
      idempotencyKey: testKey,
      source: "contract_test",
      payload: { device: "ci-runner" },
    }),
  });
  assert.equal(dupRes.status, 200);
  const dup = await dupRes.json();
  assert.equal(dup.deduplicated, true);
  assert.equal(dup.digest, probe.digest);

  const goodScript = `#!/usr/bin/env bash
set -euo pipefail
PREFIX="\${PREFIX:-/data/data/com.termux/files/usr}"
validate_environment() {
  command -v mkdir >/dev/null 2>&1 || return 1
}
trap 'exit 0' EXIT SIGINT SIGTERM
validate_environment
mkdir -p "$HOME/.yggdrasil/run"
echo "ok"
`;
  const valGoodRes = await fetch(`${BASE_URL}/api/automation/dispatch`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      action: "validate_script",
      idempotencyKey: `${testKey}_good`,
      source: "contract_test",
      payload: { code: goodScript, filename: "good.sh" },
    }),
  });
  assert.equal(valGoodRes.status, 200);
  const valGood = await valGoodRes.json();
  assert.equal(valGood.exitCode, 0);

  const badScript = `#!/bin/bash
echo "export X=1" >> ~/.bashrc
rm -rf /usr/local/something
`;
  const valBadRes = await fetch(`${BASE_URL}/api/automation/dispatch`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      action: "validate_script",
      idempotencyKey: `${testKey}_bad`,
      source: "contract_test",
      payload: { code: badScript, filename: "bad.sh" },
    }),
  });
  assert.equal(valBadRes.status, 422);
  const valBad = await valBadRes.json();
  assert.equal(valBad.exitCode, 2);

  const badActionRes = await fetch(`${BASE_URL}/api/automation/dispatch`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ action: "does_not_exist" }),
  });
  assert.equal(badActionRes.status, 400);
  const badAction = await badActionRes.json();
  assert.equal(badAction.exitCode, 64);

  const bigRes = await fetch(`${BASE_URL}/api/automation/dispatch`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ action: "health_probe", payload: { pad: "x".repeat(70000) } }),
  });
  assert.equal(bigRes.status, 413);

  const cbRes = await fetch(`${BASE_URL}/api/automation/dispatch`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      action: "health_probe",
      idempotencyKey: `${testKey}_cb`,
      callbackUrl: "http://127.0.0.1:9999/hook",
      payload: { device: "cb-test" },
    }),
  });
  assert.equal(cbRes.status, 200);
  const cbData = await cbRes.json();
  assert.equal(cbData.callbackStatus, "blocked");

  const histRes = await fetch(`${BASE_URL}/api/automation/dispatch?history=1&limit=10`);
  assert.equal(histRes.status, 200);
  const hist = await histRes.json();
  assert.ok(hist.count >= 1);

  const formats = [
    "tasker_xml",
    "macrodroid_json",
    "termux_tasker_sh",
    "termux_widget_sh",
    "termux_agent_sh",
    "device_probe_sh",
    "adb_harness_sh",
    "shizuku_bridge_sh",
    "openapi_json",
    "tailscale_setup_sh",
    "tailscale_android_sh",
    "tailscale_acl_json",
    "tailscale_pty_bridge_sh",
    "mcp_config_json",
    "mcp_stdio_mjs",
    "twa_manifest_json",
    "kotlin_bridge_kt",
  ];
  for (const fmt of formats) {
    const expRes = await fetch(`${BASE_URL}/api/automation/export?format=${fmt}&download=0`);
    assert.equal(expRes.status, 200);
    const body = await expRes.text();
    assert.ok(body.length > 50, `Export ${fmt} unexpectedly short`);
  }

  const nodeId = `test-node-${Date.now().toString(36)}`;
  const createNodeRes = await fetch(`${BASE_URL}/api/automation/nodes`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      id: nodeId,
      name: "Contract Test Node",
      platform: "termux_arm64",
      arch: "aarch64",
      batteryPercent: 88,
      thermalC: 37.2,
      wakeLock: true,
      wireguardHandshakeSec: 9,
      tailscaleIp: "100.100.42.19",
      tailscaleHostname: "ci-node.example.ts.net",
      tailnetOnline: true,
    }),
  });
  assert.equal(createNodeRes.status, 200);
  const listNodesRes = await fetch(`${BASE_URL}/api/automation/nodes`);
  const listNodes = await listNodesRes.json();
  assert.ok(listNodes.nodes.some((n) => n.id === nodeId && n.tailscaleIp === "100.100.42.19"));
  const delNodeRes = await fetch(
    `${BASE_URL}/api/automation/nodes?id=${encodeURIComponent(nodeId)}`,
    { method: "DELETE", headers: authHeaders() }
  );
  assert.equal(delNodeRes.status, 200);

  // 12. calibrate_device action with Android getprop sample
  const calRes = await fetch(`${BASE_URL}/api/automation/dispatch`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      action: "calibrate_device",
      idempotencyKey: `${testKey}_cal`,
      payload: {
        probeText: `[ro.product.manufacturer]: [samsung]\n[ro.product.model]: [SM-X810]\n[ro.soc.model]: [SM8550-AC]\n[ro.product.cpu.abi]: [arm64-v8a]\n[ro.build.version.release]: [14]\nMemTotal: 11732456 kB\ncores=8\nthermal_c=39.2`,
      },
    }),
  });
  assert.equal(calRes.status, 200);
  const cal = await calRes.json();
  assert.equal(cal.ok, true);
  assert.equal(cal.result.calibration.cpuAffinityMask, "0xF0");
  assert.equal(cal.taskerVars.runix_mmap_mb, 256);

  // 13. Tailscale status GET & peer sync POST
  const tsGetRes = await fetch(`${BASE_URL}/api/automation/tailscale`);
  assert.equal(tsGetRes.status, 200);
  const tsGet = await tsGetRes.json();
  assert.equal(tsGet.ok, true);
  assert.ok(tsGet.commands.serveHttps.includes("tailscale serve"));

  const tsBadIpRes = await fetch(`${BASE_URL}/api/automation/tailscale`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ tailscaleIp: "192.168.1.5", id: "bad-ip" }),
  });
  assert.equal(tsBadIpRes.status, 400);

  // 14. Fleet alerts GET
  const alertsRes = await fetch(`${BASE_URL}/api/automation/alerts`);
  assert.equal(alertsRes.status, 200);
  const alerts = await alertsRes.json();
  assert.equal(alerts.ok, true);
  assert.ok(typeof alerts.rules.thermalWarningC === "number");

  // 15. MCP server discovery & JSON-RPC 2.0 flow
  const mcpGetRes = await fetch(`${BASE_URL}/api/mcp`);
  assert.equal(mcpGetRes.status, 200);
  const mcpGet = await mcpGetRes.json();
  assert.equal(mcpGet.protocol, "mcp");
  assert.ok(mcpGet.toolsCount >= 10);

  const mcpInitRes = await fetch(`${BASE_URL}/api/mcp`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-03-26", clientInfo: { name: "ci" }, capabilities: {} },
    }),
  });
  assert.equal(mcpInitRes.status, 200);
  const mcpInit = await mcpInitRes.json();
  assert.equal(mcpInit.result.serverInfo.name, "runix-forge-mcp");

  const mcpCallRes = await fetch(`${BASE_URL}/api/mcp`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: { name: "runix_tailscale_topology", arguments: {} },
    }),
  });
  assert.equal(mcpCallRes.status, 200);
  const mcpCall = await mcpCallRes.json();
  assert.equal(mcpCall.result.isError, false);

  const mcpResRead = await fetch(`${BASE_URL}/api/mcp`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 3,
      method: "resources/read",
      params: { uri: "runix://system/invariants" },
    }),
  });
  assert.equal(mcpResRead.status, 200);
  const mcpReadData = await mcpResRead.json();
  assert.ok(mcpReadData.result.contents[0].text.includes("Idempotency"));

  // 16. /api/healthz probe
  const healthRes = await fetch(`${BASE_URL}/api/healthz`);
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assert.equal(health.ok, true);
  assert.equal(typeof health.geminiConfigured, "boolean");
  assert.equal(typeof health.storageWritable, "boolean");

  // 17. Pull-based Agent Jobs Queue (enqueue -> claim -> complete)
  const jobNode = `ci-worker-${Date.now().toString(36)}`;
  const enqRes = await fetch(`${BASE_URL}/api/automation/jobs`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ nodeId: jobNode, action: "health_probe", payload: { ci: true } }),
  });
  assert.equal(enqRes.status, 201);
  const enq = await enqRes.json();
  assert.equal(enq.job.status, "queued");

  const claimRes = await fetch(
    `${BASE_URL}/api/automation/jobs?nodeId=${encodeURIComponent(jobNode)}&claim=1`,
    { headers: authHeaders() }
  );
  assert.equal(claimRes.status, 200);
  const claimed = await claimRes.json();
  assert.equal(claimed.claimed, true);
  assert.equal(claimed.job.id, enq.job.id);

  const patchJobRes = await fetch(`${BASE_URL}/api/automation/jobs`, {
    method: "PATCH",
    headers: authHeaders(),
    body: JSON.stringify({ id: enq.job.id, status: "completed", exitCode: 0, stdout: "ok" }),
  });
  assert.equal(patchJobRes.status, 200);
  const patchedJob = await patchJobRes.json();
  assert.equal(patchedJob.job.status, "completed");

  // 18. Playbooks upsert -> evaluate -> delete
  const pbRes = await fetch(`${BASE_URL}/api/automation/playbooks`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      name: "CI Playbook",
      metric: "thermalC",
      operator: ">=",
      threshold: 95,
      actionType: "alert_only",
      cooldownSec: 60,
    }),
  });
  assert.equal(pbRes.status, 200);
  const pbData = await pbRes.json();
  assert.ok(pbData.playbook.id);

  const pbEvalRes = await fetch(`${BASE_URL}/api/automation/playbooks`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ runNow: true }),
  });
  assert.equal(pbEvalRes.status, 200);

  const pbDelRes = await fetch(
    `${BASE_URL}/api/automation/playbooks?id=${encodeURIComponent(pbData.playbook.id)}`,
    { method: "DELETE", headers: authHeaders() }
  );
  assert.equal(pbDelRes.status, 200);

  // 19. Scoped tokens (create -> ensure no hash leaked -> revoke)
  const tokRes = await fetch(`${BASE_URL}/api/automation/tokens`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      label: "CI MCP Scoped",
      role: "mcp_client",
      allowedTools: ["runix_health_probe"],
      expiresInDays: 7,
    }),
  });
  assert.equal(tokRes.status, 201);
  const tokCreated = await tokRes.json();
  assert.ok(tokCreated.token.startsWith("rx_"));

  const tokListRes = await fetch(`${BASE_URL}/api/automation/tokens`);
  const tokList = await tokListRes.json();
  const matchedTok = tokList.tokens.find((t) => t.id === tokCreated.record.id);
  assert.ok(matchedTok);
  assert.equal("tokenHash" in matchedTok, false);

  const tokRevokeRes = await fetch(
    `${BASE_URL}/api/automation/tokens?id=${encodeURIComponent(tokCreated.record.id)}`,
    { method: "DELETE", headers: authHeaders() }
  );
  assert.equal(tokRevokeRes.status, 200);

  // 20. Audit log & Approvals list
  const audRes = await fetch(`${BASE_URL}/api/automation/audit?limit=10`);
  assert.equal(audRes.status, 200);
  const aud = await audRes.json();
  assert.ok(aud.count >= 1);

  const aprRes = await fetch(`${BASE_URL}/api/automation/approvals`);
  assert.equal(aprRes.status, 200);

  // 21. Backup export omits secret hashes & POST restore merges cleanly
  const bakRes = await fetch(`${BASE_URL}/api/automation/backup`);
  assert.equal(bakRes.status, 200);
  const bakText = await bakRes.text();
  assert.equal(bakText.includes("tokenHash"), false);
  const restoreRes = await fetch(`${BASE_URL}/api/automation/backup`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ nodes: [], playbooks: [], jobs: [] }),
  });
  assert.equal(restoreRes.status, 200);

  // 22. New MCP tools (runix_enqueue_job, runix_audit_log)
  const mcpJobRes = await fetch(`${BASE_URL}/api/mcp`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: { name: "runix_audit_log", arguments: { limit: 5 } },
    }),
  });
  assert.equal(mcpJobRes.status, 200);
  const mcpJobData = await mcpJobRes.json();
  assert.equal(mcpJobData.result.isError, false);

  // 23. Persistent AI Memory CRUD (create -> ranked search -> patch/pin -> delete)
  const memToken = `ci_mem_${Date.now().toString(36)}`;
  const memCreateRes = await fetch(`${BASE_URL}/api/ai/memory`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      category: "calibration",
      title: `CI Calibration Memory ${memToken}`,
      content: `Verified mask 0xF0 and MMAP 256MB for ${memToken}`,
      tags: ["ci", "calibration"],
      nodeId: "ci-node-1",
      pinned: false,
      source: "manual",
    }),
  });
  assert.equal(memCreateRes.status, 201);
  const memCreated = await memCreateRes.json();
  assert.ok(memCreated.memory?.id);

  const memSearchRes = await fetch(
    `${BASE_URL}/api/ai/memory?q=${encodeURIComponent(memToken)}&ranked=1`
  );
  assert.equal(memSearchRes.status, 200);
  const memSearch = await memSearchRes.json();
  assert.ok(memSearch.memories.some((m) => m.id === memCreated.memory.id));

  const memPatchRes = await fetch(`${BASE_URL}/api/ai/memory`, {
    method: "PATCH",
    headers: authHeaders(),
    body: JSON.stringify({ id: memCreated.memory.id, pinned: true }),
  });
  assert.equal(memPatchRes.status, 200);
  const memPatched = await memPatchRes.json();
  assert.equal(memPatched.memory.pinned, true);

  const memDelRes = await fetch(
    `${BASE_URL}/api/ai/memory?id=${encodeURIComponent(memCreated.memory.id)}`,
    { method: "DELETE", headers: authHeaders() }
  );
  assert.equal(memDelRes.status, 200);

  // 24. AI Governance GET snapshot + PUT policy round-trip (restore original)
  const govGetRes = await fetch(`${BASE_URL}/api/ai/governance`);
  assert.equal(govGetRes.status, 200);
  const govGet = await govGetRes.json();
  assert.equal(govGet.ok, true);
  assert.equal(typeof govGet.geminiConfigured, "boolean");
  const origAutoEnqueue = Boolean(govGet.policy.allowAutonomousJobEnqueue);

  const govPutRes = await fetch(`${BASE_URL}/api/ai/governance`, {
    method: "PUT",
    headers: authHeaders(),
    body: JSON.stringify({ allowAutonomousJobEnqueue: !origAutoEnqueue }),
  });
  assert.equal(govPutRes.status, 200);
  const govPut = await govPutRes.json();
  assert.equal(govPut.policy.allowAutonomousJobEnqueue, !origAutoEnqueue);

  const govRestoreRes = await fetch(`${BASE_URL}/api/ai/governance`, {
    method: "PUT",
    headers: authHeaders(),
    body: JSON.stringify({ allowAutonomousJobEnqueue: origAutoEnqueue }),
  });
  assert.equal(govRestoreRes.status, 200);

  // 25. AI Calibrate rejects empty payload with 400
  const calBadRes = await fetch(`${BASE_URL}/api/ai/calibrate`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({}),
  });
  assert.equal(calBadRes.status, 400);

  // 26. AI Troubleshoot rejects empty payload with 400
  const tsBadRes = await fetch(`${BASE_URL}/api/ai/troubleshoot`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({}),
  });
  assert.equal(tsBadRes.status, 400);

  // 27. MCP AI Memory & Governance tools (save -> search -> status -> cleanup)
  const mcpSaveRes = await fetch(`${BASE_URL}/api/mcp`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 5,
      method: "tools/call",
      params: {
        name: "runix_memory_save",
        arguments: {
          category: "incident",
          title: `MCP Memory ${memToken}`,
          content: `Stored via MCP tool for ${memToken}`,
          tags: ["mcp", "ci"],
        },
      },
    }),
  });
  assert.equal(mcpSaveRes.status, 200);
  const mcpSaveData = await mcpSaveRes.json();
  assert.equal(mcpSaveData.result.isError, false);
  const mcpSavedPayload = JSON.parse(mcpSaveData.result.content[0].text);
  assert.ok(mcpSavedPayload.memory?.id);

  const mcpSearchRes = await fetch(`${BASE_URL}/api/mcp`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 6,
      method: "tools/call",
      params: { name: "runix_memory_search", arguments: { query: memToken, limit: 5 } },
    }),
  });
  assert.equal(mcpSearchRes.status, 200);
  const mcpSearchData = await mcpSearchRes.json();
  assert.equal(mcpSearchData.result.isError, false);
  assert.ok(mcpSearchData.result.content[0].text.includes(memToken));

  const mcpGovRes = await fetch(`${BASE_URL}/api/mcp`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 7,
      method: "tools/call",
      params: { name: "runix_governance_status", arguments: {} },
    }),
  });
  assert.equal(mcpGovRes.status, 200);
  const mcpGovData = await mcpGovRes.json();
  assert.equal(mcpGovData.result.isError, false);

  // Clean up MCP-created memory
  await fetch(
    `${BASE_URL}/api/ai/memory?id=${encodeURIComponent(mcpSavedPayload.memory.id)}`,
    { method: "DELETE", headers: authHeaders() }
  );

  // 28. Memory deduplication merges identical scope+title entries
  const dupTitle = `Dedup Probe ${memToken}`;
  const firstMemRes = await fetch(`${BASE_URL}/api/ai/memory`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      category: "preference",
      title: dupTitle,
      content: "Initial content",
      tags: ["first"],
    }),
  });
  assert.equal(firstMemRes.status, 201);
  const firstMem = await firstMemRes.json();
  const secondMemRes = await fetch(`${BASE_URL}/api/ai/memory`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      category: "preference",
      title: dupTitle,
      content: "Initial content with expanded details",
      tags: ["second"],
    }),
  });
  assert.equal(secondMemRes.status, 200);
  const secondMem = await secondMemRes.json();
  assert.equal(secondMem.deduplicated, true);
  assert.equal(secondMem.memory.id, firstMem.memory.id);
  assert.ok(secondMem.memory.tags.includes("first") && secondMem.memory.tags.includes("second"));
  await fetch(`${BASE_URL}/api/ai/memory?id=${encodeURIComponent(firstMem.memory.id)}`, {
    method: "DELETE",
    headers: authHeaders(),
  });

  // 29. Semantic recall ("overheating" expands to "thermal" baseline)
  const semRes = await fetch(
    `${BASE_URL}/api/ai/memory?q=${encodeURIComponent("overheating")}&ranked=1`
  );
  assert.equal(semRes.status, 200);
  const semData = await semRes.json();
  assert.ok(semData.memories.some((m) => /thermal/i.test(`${m.title} ${m.content}`)));

  // 30. Memory TTL / stale pruning endpoint
  const pruneRes = await fetch(`${BASE_URL}/api/ai/memory?prune=1&maxAgeDays=90`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  assert.equal(pruneRes.status, 200);
  const pruneData = await pruneRes.json();
  assert.equal(typeof pruneData.removedCount, "number");

  // 31. Governance schedule GET + forced sweep + rotating backup + auth hardening readout
  const schedGetRes = await fetch(`${BASE_URL}/api/ai/governance/schedule`);
  assert.equal(schedGetRes.status, 200);
  const schedGet = await schedGetRes.json();
  assert.equal(schedGet.ok, true);
  assert.ok(schedGet.authHardening && typeof schedGet.authHardening.failClosedEnabled === "boolean");

  const sweepRes = await fetch(`${BASE_URL}/api/ai/governance/schedule`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ force: true }),
  });
  assert.equal(sweepRes.status, 200);
  const sweepData = await sweepRes.json();
  assert.equal(sweepData.ok, true);
  assert.equal(typeof sweepData.complianceScore, "number");

  const rotRes = await fetch(`${BASE_URL}/api/ai/governance/schedule`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ action: "rotate_backup" }),
  });
  assert.equal(rotRes.status, 200);
  const rotData = await rotRes.json();
  assert.ok(rotData.snapshot?.filename);

  const dlRes = await fetch(
    `${BASE_URL}/api/ai/governance/schedule?downloadBackup=${encodeURIComponent(rotData.snapshot.filename)}`
  );
  assert.equal(dlRes.status, 200);
  const badDlRes = await fetch(
    `${BASE_URL}/api/ai/governance/schedule?downloadBackup=${encodeURIComponent("../automation-state.json")}`
  );
  assert.equal(badDlRes.status, 404);

  // 32. Backup schemaVersion upgraded to v5
  const bakV5Res = await fetch(`${BASE_URL}/api/automation/backup`);
  assert.equal(bakV5Res.status, 200);
  const bakV5 = await bakV5Res.json();
  assert.equal(bakV5.schemaVersion, 5);

  console.log("ALL 32 AUTOMATION, SECURITY, OPS, AI CORE, PUSH, SCHEDULE & MCP CONTRACT CHECKS PASSED");
}

run().catch((err) => {
  console.error("Contract test failed:", err);
  process.exit(1);
});
