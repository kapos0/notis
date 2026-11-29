export interface StarterVaultSeed {
  folders: string[];
  contentsByPath: Record<string, string>;
}

const WELCOME_MD = `# Notis'e Hoş Geldiniz

Bu çalışma alanı tamamen **yerel dosya sisteminizde** saklanır. Herhangi bir hesap veya bulut bağlantısı gerekmez.

## Temel Özellikler

- **Gerçek Markdown dosyaları**: Tüm notlarınız yerel \`vault/\` klasöründe \`.md\` olarak tutulur.
- **Notlar arası bağlantılar**: [[Hızlı Başlangıç]] veya [[Notlar/Proje Fikirleri|Proje Fikirleri]] gibi bağlantılarla düşüncelerinizi örün.
- **Zihin Haritası**: Sol menüden **Proje Yol Haritası** haritasını açarak fikirlerinizi görselleştirin veya herhangi bir notu tek tıkla haritaya dönüştürün.

## Yapılacaklar

- [x] Yerel not kasasını oluştur
- [ ] İlk notunu yaz ve \`[[...]]\` ile bağlantı ekle
- [ ] Bir zihin haritası düğümünü bu nota bağla

> İpucu: Sağ üstten **Düzenle / Bölünmüş / Önizleme** görünümleri arasında anında geçiş yapabilirsiniz.

#rehber #başlangıç
`;

const QUICK_START_MD = `# Hızlı Başlangıç

Notis ile düşüncelerinizi düzenli tutmak için birkaç temel kısayol ve ipucu:

## Kısayollar

- **Hızlı Not Al**: \`Ctrl + J\` (macOS: \`Cmd + J\`) veya \`Alt + N\`
- **Anında Kaydet**: \`Ctrl + S\` (macOS: \`Cmd + S\`) — ayrıca yazarken otomatik kaydedilir
- **Wiki Bağlantısı**: Metin içinde \`[[\` yazarak mevcut notlara otomatik tamamlamayla bağlanın

## Görünüm Modları

Sağ üst çubuktan **Düzenle**, **Bölünmüş** ve **Önizleme** görünümleri arasında geçiş yapabilirsiniz.

## İlgili Sayfalar

- [[Hoş Geldiniz]]
- [[Notlar/Proje Fikirleri|Proje Fikirleri]]

#rehber #kısayollar
`;

const PROJECT_IDEAS_MD = `# Proje Fikirleri

Aklınıza gelen ürün, yazılım veya içerik fikirlerini burada toplayabilirsiniz.

## Aktif Fikirler

- [ ] Haftalık öğrenme günlüğü şablonu oluştur
- [ ] Ana hedefleri **Proje Yol Haritası** zihin haritasında dallandır
- [ ] Önemli notları PDF olarak dışa aktarıp arşivle

## Bağlantılar

- [[Hoş Geldiniz]]
- [[Hızlı Başlangıç]]

#proje #fikirler
`;

const ROADMAP_MINDMAP_JSON = JSON.stringify(
  {
    version: 1,
    nodes: [
      {
        id: 'node_root',
        label: 'Kişisel Bilgi Sistemi',
        x: 90,
        y: 220,
        color: 'indigo',
        notePath: 'Hoş Geldiniz.md',
        notes: 'Ana merkez',
      },
      {
        id: 'node_notes',
        label: 'Markdown Notları',
        x: 360,
        y: 110,
        color: 'sky',
        notePath: 'Hızlı Başlangıç.md',
        notes: 'Hızlı yazım ve [[bağlantılar]]',
      },
      {
        id: 'node_ideas',
        label: 'Proje Fikirleri',
        x: 360,
        y: 240,
        color: 'emerald',
        notePath: 'Notlar/Proje Fikirleri.md',
        notes: 'Fikir havuzu',
      },
      {
        id: 'node_local',
        label: 'Yerel Depolama',
        x: 360,
        y: 370,
        color: 'amber',
        notes: 'Hesapsız, %100 lokal .md dosyaları',
      },
      {
        id: 'node_tasks',
        label: 'Haftalık Hedefler',
        x: 640,
        y: 240,
        color: 'rose',
        notes: 'Etkileşimli görev listeleri',
      },
    ],
    edges: [
      { id: 'edge_1', source: 'node_root', target: 'node_notes' },
      { id: 'edge_2', source: 'node_root', target: 'node_ideas' },
      { id: 'edge_3', source: 'node_root', target: 'node_local' },
      { id: 'edge_4', source: 'node_ideas', target: 'node_tasks' },
    ],
    viewport: { x: 24, y: 24, zoom: 1 },
  },
  null,
  2
);

export const STARTER_VAULT_SEED: StarterVaultSeed = {
  folders: ['Notlar', 'Zihin Haritaları'],
  contentsByPath: {
    'Hoş Geldiniz.md': WELCOME_MD,
    'Hızlı Başlangıç.md': QUICK_START_MD,
    'Notlar/Proje Fikirleri.md': PROJECT_IDEAS_MD,
    'Zihin Haritaları/Proje Yol Haritası.mindmap.json': ROADMAP_MINDMAP_JSON,
  },
};
