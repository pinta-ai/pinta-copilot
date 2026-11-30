import { attachGuard } from '@pinta-ai/core';
import { describe, it, expect } from 'vitest';
import { buildOtlpPayload } from '../../src/core/otlp';

const TRACE = '01HQXM7Y9YZJ8MK7Z6P3X1V8R0';
function attrs(p: ReturnType<typeof buildOtlpPayload>) {
  return p.resourceSpans[0].scopeSpans[0].spans[0].attributes;
}
function val(a: any) {
  return a ? Object.values(a.value)[0] : undefined;
}
function get(p: ReturnType<typeof buildOtlpPayload>, key: string) {
  return val(attrs(p).find((a: any) => a.key === key));
}

describe('buildOtlpPayload — copilot', () => {
  it.each(['tool_response', 'tool_result', 'toolResult'])('attributes only returned content to output in %s', (field) => {
    const inputKey = `sk-${'FAKE0'.repeat(9)}input`;
    const outputKey = `sk-${'FAKE0'.repeat(9)}output`;
    const result = field === 'tool_response' ? { stdout: outputKey }
      : field === 'tool_result' ? { text_result_for_llm: outputKey, diagnostics: inputKey }
        : { textResultForLlm: outputKey, diagnostics: inputKey };
    const payload = buildOtlpPayload({
      event: {
        hook_event_name: 'PostToolUse', session_id: 'credential-scope',
        tool_name: 'read_file', tool_input: { note: inputKey }, [field]: result,
      },
      traceId: TRACE, surface: field === 'tool_response' ? 'ext' : 'cli',
    });
    // Core no longer detects or masks: no facts, the original text is present,
    // and the manager is told how to mask through `pinta.mask_hints`.
    expect(get(payload, 'pinta.facts')).toBeUndefined();
    expect(get(payload, 'pinta.credential_matches')).toBeUndefined();
    const hints = JSON.parse(get(payload, 'pinta.mask_hints'));
    expect(hints.v).toBe(1);
    expect(hints.bash).toEqual(expect.arrayContaining(['copilot.tool_input']));
    expect(JSON.stringify(payload)).toContain(inputKey);
    expect(JSON.stringify(payload)).toContain(outputKey);
  });

  it('one span per call, span name copilot.<snake>', () => {
    const p = buildOtlpPayload({
      event: { hook_event_name: 'SessionStart', session_id: 's', cwd: '/t' },
      traceId: TRACE,
      surface: 'cli',
    });
    expect(p.resourceSpans[0].scopeSpans[0].spans).toHaveLength(1);
    expect(p.resourceSpans[0].scopeSpans[0].spans[0].name).toBe('copilot.session_start');
  });

  it('sets ingest.type=copilot, copilot.hook, copilot.surface', () => {
    const p = buildOtlpPayload({
      event: { hook_event_name: 'PreToolUse', session_id: 's', cwd: '/t', tool_name: 'bash' },
      traceId: TRACE,
      surface: 'ext',
    });
    expect(get(p, 'ingest.type')).toBe('copilot');
    expect(get(p, 'copilot.hook')).toBe('PreToolUse');
    expect(get(p, 'copilot.surface')).toBe('ext');
  });

  it('Bronze-flattens top-level fields into copilot.* (snake, CLI)', () => {
    const p = buildOtlpPayload({
      event: { hook_event_name: 'PreToolUse', session_id: 's', cwd: '/t', tool_name: 'bash', tool_input: { command: 'echo hi' } },
      traceId: TRACE,
      surface: 'cli',
    });
    expect(get(p, 'copilot.tool_name')).toBe('bash');
    expect(get(p, 'copilot.session_id')).toBe('s');
    expect(get(p, 'copilot.tool_input')).toContain('echo hi');
  });

  it('handles permissionRequest camelCase + hookName discriminator', () => {
    const p = buildOtlpPayload({
      event: { hookName: 'permissionRequest', sessionId: 's', cwd: '/t', toolName: 'bash', toolInput: { command: 'x' }, permissionSuggestions: [] },
      traceId: TRACE,
      surface: 'cli',
    });
    expect(get(p, 'copilot.hook')).toBe('permissionRequest');
    expect(p.resourceSpans[0].scopeSpans[0].spans[0].name).toBe('copilot.permission_request');
    expect(get(p, 'copilot.toolName')).toBe('bash');
    expect(get(p, 'copilot.sessionId')).toBe('s');
    expect(attrs(p).find((a: any) => a.key === 'copilot.hookName')).toBeUndefined();
  });

  it('preserves ext-only fields (tool_use_id, transcript_path)', () => {
    const p = buildOtlpPayload({
      event: { hook_event_name: 'PreToolUse', session_id: 'e', transcript_path: '/x.jsonl', tool_name: 'read_file', tool_input: {}, tool_use_id: 'call_1__vscode-1' },
      traceId: TRACE,
      surface: 'ext',
    });
    expect(get(p, 'copilot.tool_use_id')).toBe('call_1__vscode-1');
    expect(get(p, 'copilot.transcript_path')).toBe('/x.jsonl');
  });

  it('service.name=copilot, sdk=pinta-copilot, no member.identity.*', () => {
    const p = buildOtlpPayload({ event: { hook_event_name: 'Stop', session_id: 's', cwd: '/t' }, traceId: TRACE, surface: 'cli' });
    const r = p.resourceSpans[0].resource.attributes;
    expect(val(r.find((a: any) => a.key === 'service.name'))).toBe('copilot');
    expect(val(r.find((a: any) => a.key === 'telemetry.sdk.name'))).toBe('pinta-copilot');
    expect(r.find((a: any) => a.key === 'member.identity.id')).toBeUndefined();
  });

  it('carries no pinta.guard.* itself; the verdict is attached to the same span afterwards', () => {
    const p = buildOtlpPayload({
      event: { hook_event_name: 'PreToolUse', session_id: 's', cwd: '/t', tool_name: 'bash', tool_input: {} },
      traceId: TRACE,
      surface: 'cli',
    });
    expect(p.resourceSpans[0].scopeSpans[0].spans[0].attributes.some((a: any) => a.key.startsWith('pinta.guard.'))).toBe(false);
    attachGuard(p, { decision: 'DENY', reason: 'deny_credentials', userMessage: null, durationMs: 8 });
    expect(get(p, 'pinta.guard.decision')).toBe('deny');
    expect(get(p, 'pinta.guard.matched_rule')).toBe('deny_credentials');
    expect(get(p, 'pinta.guard.duration_ms')).toBe(8);
  });
});
