export type QuickCaptureMode = 'daily' | 'inbox';

export interface QuickCaptureInput {
  mode: QuickCaptureMode;
  text: string;
  title?: string;
  isTask?: boolean;
  now?: Date;
  existingContent?: string;
}

export interface QuickCaptureResult {
  relPath: string;
  folder: string;
  name: string;
  content: string;
}

const pad2 = (n: number): string => String(n).padStart(2, '0');

export const formatLocalDateKey = (date: Date): string => {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  return `${year}-${month}-${day}`;
};

export const formatLocalTimeShort = (date: Date): string => {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
};

export const sanitizeFileNamePart = (raw: string): string => {
  return raw.replace(/[\\/:*?"<>|]/g, '-').trim();
};

const formatCaptureBlock = (
  text: string,
  timeStr: string,
  isTask: boolean,
  mode: QuickCaptureMode
): string => {
  const trimmed = text.trim();
  const lines = trimmed.split(/\r?\n/);

  if (isTask) {
    if (lines.length === 1) {
      return mode === 'daily'
        ? `- [ ] **${timeStr}** — ${lines[0]}`
        : `- [ ] ${lines[0]}`;
    }
    const [first, ...rest] = lines;
    const indented = rest.map((l) => `  ${l}`).join('\n');
    return mode === 'daily'
      ? `- [ ] **${timeStr}** — ${first}\n${indented}`
      : `- [ ] ${first}\n${indented}`;
  }

  if (mode === 'daily') {
    if (lines.length === 1) {
      return `- **${timeStr}** — ${lines[0]}`;
    }
    return `### ${timeStr}\n\n${trimmed}`;
  }

  return trimmed;
};

export const buildQuickCaptureTarget = (
  input: QuickCaptureInput
): QuickCaptureResult => {
  const now = input.now ?? new Date();
  const dateKey = formatLocalDateKey(now);
  const timeStr = formatLocalTimeShort(now);
  const block = formatCaptureBlock(
    input.text,
    timeStr,
    Boolean(input.isTask),
    input.mode
  );

  if (input.mode === 'daily') {
    const folder = 'Günlükler';
    const name = dateKey;
    const relPath = `${folder}/${name}.md`;
    const base = (input.existingContent ?? '').trimEnd();

    const content = base
      ? `${base}\n\n${block}\n`
      : `# ${dateKey} — Günlük Not\n\n${block}\n`;

    return { relPath, folder, name, content };
  }

  const folder = 'Gelen Kutusu';
  const rawTitle = sanitizeFileNamePart(input.title || '');
  const seconds = pad2(now.getSeconds());
  const defaultTitle = `Hızlı Not ${dateKey} ${pad2(now.getHours())}-${pad2(
    now.getMinutes()
  )}-${seconds}`;
  const name = rawTitle || defaultTitle;
  const relPath = `${folder}/${name}.md`;
  const existing = (input.existingContent ?? '').trimEnd();

  const content = existing
    ? `${existing}\n\n${block}\n`
    : `# ${name}\n\n${block}\n\n*Oluşturulma: ${dateKey} ${timeStr}*\n`;

  return { relPath, folder, name, content };
};
