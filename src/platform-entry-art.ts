// Decorative vectors for the two access cards; no external assets or requests.
const icon = (paths: string) =>
  `<svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true" focusable="false">${paths}</svg>`;
export const entryIcons = {
  search: icon(
    '<circle cx="13" cy="13" r="8" fill="none" stroke="#382054" stroke-width="2.6"/><path d="m19 19 8 8" stroke="#B26E28" stroke-width="4" stroke-linecap="round"/><path d="M9 13c0-2 2-4 4-4" fill="none" stroke="#C27B2D" stroke-width="1.8" stroke-linecap="round"/>',
  ),
  shop: icon(
    '<path d="M6 13h20v15H6z" fill="#382054"/><path d="M10 28V18h6v10m4-10h4v5h-4z" fill="#F5D681"/><path d="M4 13 7 5h18l3 8c0 3-4 3-5 1-1 2-5 2-7 0-1 2-5 2-7 0-1 2-5 2-5-1z" fill="#547652"/><path d="m10 5-2 8h5l1-8m4 0 1 8h5l-2-8" fill="#FFF6E9"/>',
  ),
  arrow: icon(
    '<path d="M7 16h17m-7-7 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  ),
  person: icon(
    '<circle cx="16" cy="10" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7 26v-3a9 9 0 0 1 18 0v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  ),
  lock: icon(
    '<rect x="7" y="13" width="18" height="15" rx="3" fill="currentColor"/><path d="M11 13V9a5 5 0 0 1 10 0v4" fill="none" stroke="currentColor" stroke-width="2.5"/><circle cx="16" cy="20" r="2" fill="#FAECD1"/>',
  ),
  spark: icon(
    '<path d="M16 3c1 8 4 11 12 13-8 2-11 5-12 13-2-8-5-11-13-13 8-2 11-5 13-13zM27 1l1 3 3 1-3 1-1 3-1-3-3-1 3-1z" fill="currentColor"/>',
  ),
};
const scene = (shapes: string) =>
  `<svg class="entry-art" viewBox="0 0 248 160" aria-hidden="true" focusable="false">${shapes}</svg>`;
export const entryArt = {
  basket: scene(`<ellipse cx="145" cy="143" rx="101" ry="12" fill="#DBB45C" opacity=".17"/>
 <circle cx="41" cy="111" r="5" fill="#B694AD"/><circle cx="25" cy="101" r="4" fill="#83A479"/><circle cx="45" cy="75" r="4" fill="#E9C681"/><circle cx="224" cy="112" r="5" fill="#EAC77B"/>
 <path d="M77 134c-16-2-24-9-26-18 12-1 23 5 26 18zm-2-1c-11-8-11-17-8-24 9 4 13 12 8 24zm0 0c-14 3-24 1-28-7 12-4 22-1 28 7z" fill="#759766"/>
 <path d="M194 20c0-12-9-20-20-20s-20 8-20 20c0 14 20 34 20 34s20-20 20-34z" fill="#FFF8E7" stroke="#95642D" stroke-width="1.6"/><circle cx="174" cy="19" r="8" fill="#E9AD4B"/>
 <path d="m201 17 12-5m-13 13 16 1m-20-18 7-7" stroke="#E8B94F" stroke-width="3" stroke-linecap="round"/>
 <path d="M161 112c3-29 17-62 38-71 15-6 28 5 22 17-6 12-33 42-46 60z" fill="#D99B46" stroke="#9E6436" stroke-width="2"/>
 <path d="m188 62 12 3m-20 10 12 4m-20 9 12 4" stroke="#F7CB81" stroke-width="4" stroke-linecap="round"/>
 <path d="M89 96V66l10-17h27l12 16v39z" fill="#FAEDD1" stroke="#B49165" stroke-width="2"/><path d="M99 49v14h31l-4-14" fill="#FFF8EB" stroke="#B49165" stroke-width="2"/><path d="M107 74c-9-7-16 5 8 14 21-9 13-22 2-14l-2 3z" fill="#E6AD57"/>
 <path d="M145 104c-13-10-19-23-15-30 3-5 8-4 12 0-4-18 8-24 16-11 8-14 20-8 16 5 13-7 17 4 12 12-6 10-19 18-31 25z" fill="#82A476" stroke="#5B7C58" stroke-width="2"/><path d="M154 104c6-11 10-22 11-35m-11 30c-5-9-10-12-14-15" fill="none" stroke="#5B7C58" stroke-width="2"/>
 <path d="M146 91c15-7 25 4 25 13 0 13-26 16-33 4-4-7 0-14 8-17z" fill="#CF7646"/><path d="m150 92 5-4 3 4 7 1-5 4-5-2-6 3z" fill="#547652"/>
 <path d="M103 115 73 79" stroke="#55304F" stroke-width="7" stroke-linecap="round"/>
 <path d="M82 106h129l-14 39H98z" fill="#E3A645" stroke="#9F6334" stroke-width="2.5"/><rect x="75" y="98" width="143" height="12" rx="6" fill="#F2BD62" stroke="#9F6334" stroke-width="2"/>
 <path d="m108 118 4 18m13-19 3 19m15-19 1 19m17-19-1 19m18-19-3 19m19-19-5 18" stroke="#AC6F32" stroke-width="4" stroke-linecap="round"/>`),
  store:
    scene(`<ellipse cx="122" cy="145" rx="110" ry="10" fill="#D9B466" opacity=".18"/><circle cx="31" cy="113" r="5" fill="#7B9C75"/><circle cx="223" cy="58" r="5" fill="#B38FA6"/>
 <path d="M202 40c0-9 4-12 11-13-7-2-11-6-11-13-2 7-5 11-12 13 7 1 10 4 12 13z" fill="#E9AB49"/>
 <path d="M49 73h114v69H49z" fill="#F2CD84" stroke="#735443" stroke-width="2"/><path d="M58 84h45v58H58z" fill="#F9DDA4"/><path d="M64 98h32v44H64z" fill="#AB753D" stroke="#795732" stroke-width="2"/><path d="M70 104h20v19H70z" fill="#FFF1CE"/><circle cx="89" cy="132" r="2.5" fill="#F1C765"/><path d="M109 97h43v30h-43z" fill="#FFECB7" stroke="#A7713D" stroke-width="3"/><path d="m111 118 19-19m-4 25 23-22" stroke="#FFF8E5" stroke-width="3"/>
 <path d="m42 78 11-25a8 8 0 0 1 8-5h91a9 9 0 0 1 9 5l12 25v8c0 11-18 12-21 1-2 11-16 11-19 0-3 11-17 11-20 0-2 11-16 11-19 0-2 11-17 11-20 0-3 11-19 11-22 0-2 8-10 7-10-1z" fill="#76986C" stroke="#517452" stroke-width="2"/>
 <path d="m62 51-9 26v10c3 10 19 10 21 0V77l8-26zm38 0-6 27v9c3 11 17 10 19 0v-9l2-27zm35 0 2 26v11c3 10 15 10 17-1v-9l-8-27z" fill="#F6EDD1"/>
 <path d="M38 138c-12-4-15-15-10-21 7 2 12 11 13 16-3-13 4-24 9-21 6 6 2 20-10 26z" fill="#73966B"/><path d="M28 134h23l-4 12H32z" fill="#DA9A4E"/>
 <path d="M152 79h75a7 7 0 0 1 7 7v50h-89V86a7 7 0 0 1 7-7z" fill="#FFF8E5" stroke="#9F8563" stroke-width="2"/><path d="M154 123h70" stroke="#BDAE83" stroke-width="2"/>
 <path d="M163 120v-12m16 12V98m16 22V89m16 31V85" stroke="#85A36F" stroke-width="9"/><path d="M211 120V85" stroke="#DCAB56" stroke-width="9"/>
 <circle cx="219" cy="137" r="15" fill="#6C925F" stroke="#F8F1D9" stroke-width="2"/><path d="m211 137 6 5 9-11" fill="none" stroke="#FFF7E6" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`),
};
