import '../env.ts';
import { captureCli } from '../harness.ts';
import type { PreviewScene } from '../types.ts';

export const cliBannerScenes: readonly PreviewScene[] = [
  {
    id: 'cli/banner',
    group: 'cli',
    title: 'CLI Banner',
    description: 'MY SKILLS logo and command overview.',
    columns: 100,
    render: () => captureCli([], { columns: 100 }),
  },
  {
    id: 'cli/banner-compact',
    group: 'cli',
    title: 'Compact CLI Banner',
    description: 'Single-line MY SKILLS logo in narrow terminals.',
    columns: 64,
    render: () => captureCli([], { columns: 64 }),
  },
  {
    id: 'cli/help',
    group: 'cli',
    title: 'CLI Help',
    description: 'Full `skills --help` reference including JSON options for check and update.',
    columns: 100,
    render: () => captureCli(['--help'], { columns: 100 }),
  },
  {
    id: 'cli/remove-help',
    group: 'cli',
    title: 'Remove Help',
    description: 'Options and examples shown by `my-skills rm --help`.',
    columns: 100,
    render: () => captureCli(['rm', '--help'], { columns: 100 }),
  },
];
