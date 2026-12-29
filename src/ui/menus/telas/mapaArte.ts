// Ilustrações vetoriais do mapa do mundo (desenho próprio, sem imagens externas).
// TERRENO estica com o painel; os MARCOS mantêm a proporção e repetem o que o jogador vê nas fases.

/** Terreno de Kardavel (viewBox 1000×400): mar, continente, um relevo por região, rio e estrada. */
export const TERRENO = `
<defs>
  <linearGradient id="mpMar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d4457"/><stop offset="1" stop-color="#0f2735"/></linearGradient>
  <linearGradient id="mpCeu" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3b2a6a" stop-opacity="0"/><stop offset="1" stop-color="#4a3390"/></linearGradient>
</defs>
<rect width="1000" height="400" fill="url(#mpMar)"/>
<g fill="none" stroke="#3b7086" stroke-width="2" opacity=".45">
  <path d="M20 40q14-8 28 0t28 0M120 22q14-8 28 0t28 0M30 372q14-8 28 0t28 0M350 388q14-8 28 0t28 0M640 385q14-8 28 0t28 0"/>
</g>
<path d="M18 150C40 84 120 66 190 74c60-46 150-60 230-34 70-30 170-34 250-10 90-24 190 0 226 70 50 40 70 120 50 190-14 60-90 92-170 82-70 26-170 24-236 4-80 24-190 22-250-6-80 18-190 12-236-40C10 290 2 200 18 150Z" fill="#0b1c26" opacity=".55" transform="translate(5 9)"/>
<path d="M18 150C40 84 120 66 190 74c60-46 150-60 230-34 70-30 170-34 250-10 90-24 190 0 226 70 50 40 70 120 50 190-14 60-90 92-170 82-70 26-170 24-236 4-80 24-190 22-250-6-80 18-190 12-236-40C10 290 2 200 18 150Z" fill="#7f9a4c" stroke="#d9c58a" stroke-width="5"/>
<path d="M120 236c60-40 170-36 206 10 26 50 6 100-40 112-60 14-150 10-190-24-26-30-14-74 24-98Z" fill="#3c6b33"/>
<path d="M262 88c60-48 150-46 214-14 34 34 26 92-20 112-60 22-150 20-190-10-34-28-34-66-4-88Z" fill="#53655f"/>
<path d="M424 236c60-36 170-34 214 2 34 44 20 104-30 118-60 16-150 14-190-12-34-30-32-80 6-108Z" fill="#d9ae66"/>
<path d="M590 66c70-36 170-30 214 16 24 40 8 88-38 104-60 16-140 12-180-14-34-30-32-80 4-106Z" fill="#4a2426"/>
<path d="M786 210c50-32 120-26 154 14 20 50 4 108-36 128-46 16-100 10-128-20-28-36-24-92 10-122Z" fill="#574392"/>
<rect x="700" y="0" width="300" height="400" fill="url(#mpCeu)" opacity=".35"/>
<g fill="none" stroke-linecap="round">
  <path d="M598 150c40 24 70-10 104 10s50 22 92 4" stroke="#ff7a2a" stroke-width="6"/>
  <path d="M440 330c30-14 50 6 82-6M540 344c24-12 44 2 70-8M470 262c24-10 40 4 62-6" stroke="#b98a48" stroke-width="3"/>
  <path d="M250 76c-10 60-46 90-30 150s-14 90-60 150" stroke="#4f93ad" stroke-width="7"/>
</g>
<g fill="#2a5227"><path d="M112 330l12-30 12 30zM138 344l13-32 13 32zM290 330l12-30 12 30zM312 306l11-28 11 28zM264 350l12-28 12 28zM108 290l10-24 10 24z"/></g>
<g fill="#6d817a"><path d="M262 150l22-34 22 34zM440 140l18-30 18 30z"/></g>
<g fill="#2c1316"><path d="M584 120l18-44 18 44zM776 124l16-40 18 40z"/></g>
<g fill="#8f7fd0"><path d="M800 330l10-26 10 26zM916 316l9-24 9 24zM898 244l8-20 8 20z"/></g>`;

/** Marco de cada região (viewBox 120×84, base em y=80). */
export const MARCO: Record<string, string> = {
  vila: `<path d="M50 80V28h20v52z" fill="#cfc4ae"/><path d="M60 28h10v52H60z" fill="#a99e88"/><path d="M45 30L60 6l15 24z" fill="#b34a3a"/><path d="M60 6l15 24H60z" fill="#8c3529"/><path d="M56 44h7v11h-7z" fill="#ffd77a"/>
    <path d="M16 80V58h26v22z" fill="#e6d9bd"/><path d="M11 60l18-17 18 17z" fill="#b34a3a"/><path d="M26 66h8v14h-8z" fill="#6b4a30"/>
    <path d="M78 80V60h27v20z" fill="#d8caab"/><path d="M73 62l18-17 19 17z" fill="#9c4033"/><path d="M85 66h8v8h-8z" fill="#ffd77a"/>`,
  bosque: `<path d="M8 80c14-4 18-16 24-34 4 20 2 26 10 34z" fill="#4d3725"/><path d="M112 80c-14-4-18-16-24-34-4 20-2 26-10 34z" fill="#3d2b1c"/>
    <path d="M42 80c6-14 4-26 0-40h36c-4 14-6 26 0 40-8-3-10-10-18-10s-10 7-18 10z" fill="#5f432c"/>
    <path d="M24 38C18 20 38 4 60 6s44 12 36 32c-10 12-60 12-72 0z" fill="#2f6e2c"/><path d="M32 24c6-12 22-16 34-14-12 4-22 10-34 14z" fill="#62a03a"/>
    <path d="M50 52l7 3-7 3zM70 52l-7 3 7 3z" fill="#ffe36a"/><path d="M52 63c5 4 11 4 16 0" stroke="#2a1c10" stroke-width="3" fill="none"/>`,
  catacumbas: `<path d="M8 80C16 48 36 30 60 30s44 18 52 50z" fill="#3c4a45"/><path d="M40 80V52c0-26 40-26 40 0v28z" fill="#cfc6ac"/><path d="M47 80V56c0-18 26-18 26 0v24z" fill="#0d1a1a"/>
    <path d="M44 30c0-20 32-20 32 0 0 7-4 8-5 14H49c-1-6-5-7-5-14z" fill="#e6dec4"/><circle cx="53" cy="30" r="4.5" fill="#1a2624"/><circle cx="67" cy="30" r="4.5" fill="#1a2624"/><path d="M58 37l2-4 2 4z" fill="#1a2624"/>
    <circle cx="53" cy="30" r="1.6" fill="#6ff0d0"/><circle cx="67" cy="30" r="1.6" fill="#6ff0d0"/><path d="M52 80c2-10 14-10 16 0z" fill="#6ff0d0" opacity=".55"/>
    <path d="M20 80V64h9v16zM92 80V66h8v14z" fill="#8a958c"/>`,
  dunas: `<path d="M2 80c22-20 40-8 58-14s36-4 58 14z" fill="#e8c27a"/><path d="M34 70c-4-28 6-50 28-52 20-2 32 18 28 48l-8 6H42z" fill="#c99656"/>
    <path d="M46 68c-3-22 2-36 15-37 13 0 18 14 15 35-8 8-22 10-30 2z" fill="#e3bb7c"/><path d="M34 60c4-6 6-8 10-9l2 18-10 2zM88 58c-4-6-6-8-10-8l-2 18 9 2z" fill="#2f8f9f"/>
    <path d="M50 46h9v3h-9zM65 46h9v3h-9z" fill="#4a2f16"/><path d="M58 18c-3-9 7-13 9-6-3 0-3 3-1 6z" fill="#3aa0b0"/><path d="M57 60h10" stroke="#8a5a2a" stroke-width="2"/><path d="M20 80c14-12 40-10 58-6 14 3 22 2 30 6z" fill="#d7a75e"/>`,
  cidadela: `<path d="M6 80l12-22h84l12 22z" fill="#1e1012"/><path d="M24 80V38h14v42zM82 80V38h14v42z" fill="#3a1c1e"/><path d="M20 40l11-26 11 26zM78 40l11-26 11 26z" fill="#541f1d"/>
    <path d="M40 80V30h40v50z" fill="#2b1416"/><path d="M38 32V18l8 7 6-15 8 13 8-13 6 15 8-7v14z" fill="#6a241c"/><path d="M50 80V62c0-14 20-14 20 0v18z" fill="#ff7a2a"/><path d="M55 80V66c0-8 10-8 10 0v14z" fill="#ffd05a"/>
    <path d="M29 48h4v9h-4zM87 48h4v9h-4zM52 40h4v8h-4zM64 40h4v8h-4z" fill="#ffb040"/>`,
  picos: `<path d="M22 44h76L82 62l-12 4-10 14-10-14-14-6z" fill="#3b3157"/><path d="M22 44c14-8 62-8 76 0-16 7-60 7-76 0z" fill="#e8e4fb"/>
    <path d="M60 4l11 20-7 20h-9l-7-20z" fill="#9fe8ff"/><path d="M60 4l11 20-7 20h-4z" fill="#5fb4e8"/><path d="M42 20l7 12-4 12h-6l-4-12z" fill="#c9b8ff"/><path d="M80 18l7 12-4 13h-6l-4-13z" fill="#8a78e0"/>
    <path d="M4 58h18l-6 8-4 6-4-6zM98 66h16l-5 7-4 5-3-5z" fill="#4a3e6e"/><path d="M4 58c4-3 14-3 18 0zM98 66c4-3 12-3 16 0z" fill="#d8d2f2"/>`,
};

export const CADEADO = '<svg class="mp-cad" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="#ffe0a0" stroke-width="2.6"/><rect x="4.5" y="10.5" width="15" height="11" rx="2.5" fill="#e0b050"/><path d="M12 14v4" stroke="#4a3210" stroke-width="2.6" stroke-linecap="round"/></svg>';
export const CAVEIRA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5c-5.5 0-9 3.7-9 8.5 0 3 1.3 5 3.5 6.200V21h11v-3.800C19.7 16 21 14 21 11c0-4.8-3.5-8.5-9-8.500z" fill="currentColor"/><circle cx="8.3" cy="11.5" r="2.3" fill="#20121a"/><circle cx="15.7" cy="11.5" r="2.3" fill="#20121a"/><path d="M10.5 21v-2.500M13.5 21v-2.5" stroke="#20121a" stroke-width="1.3"/></svg>';
