import { PluginManifest } from '@erxes/core-contract';
import { describe, expect, it } from 'vite-plus/test';
import { manifest } from '#/core.ts';

describe('the manifest core reads', () => {
  it('has Mongolian for every word core shows from it', () => {
    const sent = PluginManifest.parse(manifest);

    const shown = [
      sent.title,
      ...(sent.timelines ?? []).map((timeline) => timeline.label),
      ...(sent.activityTypes ?? []).map((type) => type.label),
    ];

    expect(shown.filter((word) => !sent.translations?.mn?.[word])).toEqual([]);
  });
});
