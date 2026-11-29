import type { VaultItem } from '../types/vault';
import {
  formatLocalDateKey,
  formatLocalTimeShort,
  sanitizeFileNamePart,
} from './quickCaptureUtils';

export const TEMPLATES_FOLDER = 'Şablonlar';

export interface NoteTemplate {
  id: string;
  name: string;
  description: string;
  content: string;
  isBuiltIn: boolean;
  path?: string;
}

export const BUILTIN_NOTE_TEMPLATES: NoteTemplate[] = [
  {
    id: 'builtin:blank',
    name: 'Boş Not',
    description: 'Yalnızca başlık içeren sade başlangıç',
    isBuiltIn: true,
    content: '# {{title}}\n\n',
  },
  {
    id: 'builtin:meeting',
    name: 'Toplantı Notu',
    description: 'Gündem, katılımcılar, kararlar ve aksiyon maddeleri',
    isBuiltIn: true,
    content: `# {{title}}

**Tarih:** {{date}} {{time}}  
**Katılımcılar:** 

## Gündem
- 

## Alınan Kararlar
- 

## Aksiyon Maddeleri
- [ ] 

#toplantı
`,
  },
  {
    id: 'builtin:daily',
    name: 'Günlük Plan',
    description: 'Günün odağı, yapılacaklar ve akşam özeti',
    isBuiltIn: true,
    content: `# {{title}}

**Tarih:** {{date}}

## Günün Odağı
- [ ] 

## Notlar & Fikirler


## Günün Özeti
- 

#günlük
`,
  },
  {
    id: 'builtin:project',
    name: 'Proje Taslağı',
    description: 'Amaç, kapsam adımları ve ilgili not bağlantıları',
    isBuiltIn: true,
    content: `# {{title}}

**Oluşturulma:** {{date}}

## Amaç


## Adımlar
- [ ] Araştırma ve kapsam belirleme
- [ ] İlk prototip / taslak
- [ ] Gözden geçirme ve tamamlama

## İlgili Notlar
- [[Hoş Geldiniz]]

#proje
`,
  },
  {
    id: 'builtin:book',
    name: 'Kitap / Kaynak Özeti',
    description: 'Temel fikirler, alıntılar ve kişisel çıkarımlar',
    isBuiltIn: true,
    content: `# {{title}}

**Yazar / Kaynak:** 
**Tarih:** {{date}}

## Temel Fikirler
- 

## Öne Çıkan Alıntılar
> 

## Kişisel Çıkarımlar


#okuma
`,
  },
];

export const applyNoteTemplate = (
  templateContent: string,
  options: { title: string; now?: Date }
): string => {
  const now = options.now ?? new Date();
  const title = options.title.trim() || 'Yeni Not';
  const dateStr = formatLocalDateKey(now);
  const timeStr = formatLocalTimeShort(now);

  return templateContent
    .replace(/\{\{\s*(?:title|baslik|başlık)\s*\}\}/gi, title)
    .replace(/\{\{\s*(?:date|tarih)\s*\}\}/gi, dateStr)
    .replace(/\{\{\s*(?:time|saat)\s*\}\}/gi, timeStr);
};

export const isTemplateFile = (file: Pick<VaultItem, 'type' | 'folder'>): boolean => {
  if (file.type !== 'markdown') return false;
  return (
    file.folder === TEMPLATES_FOLDER ||
    file.folder.startsWith(`${TEMPLATES_FOLDER}/`)
  );
};

export const buildTemplateList = (
  files: VaultItem[],
  contentsByPath: Record<string, string>
): NoteTemplate[] => {
  const customTemplates: NoteTemplate[] = files
    .filter(isTemplateFile)
    .map((file) => {
      const content = contentsByPath[file.path] ?? '';
      const firstBodyLine = content
        .split(/\r?\n/)
        .map((line) => line.replace(/^#+\s*/, '').trim())
        .find((line) => line.length > 0);
      return {
        id: `custom:${file.path}`,
        name: file.name,
        description: firstBodyLine
          ? firstBodyLine.slice(0, 72)
          : 'Özel şablon dosyası',
        content,
        isBuiltIn: false,
        path: file.path,
      };
    });

  return [...BUILTIN_NOTE_TEMPLATES, ...customTemplates];
};

export const buildCustomTemplateTarget = (
  rawName: string,
  rawContent: string
): { relPath: string; folder: string; name: string; content: string } => {
  const cleanName = sanitizeFileNamePart(rawName).replace(/\.md$/i, '').trim();
  const name = cleanName || 'Yeni Şablon';
  const normalizedContent = rawContent.trim()
    ? `${rawContent.replace(/\s+$/, '')}\n`
    : `# {{title}}\n\n**Tarih:** {{date}}\n\n`;

  return {
    relPath: `${TEMPLATES_FOLDER}/${name}.md`,
    folder: TEMPLATES_FOLDER,
    name,
    content: normalizedContent,
  };
};
