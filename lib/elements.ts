// Z|symbol|name (kk)|atomic mass — layout is computed from Z.
const RAW = `1 H Сутек 1,008|2 He Гелий 4,003|3 Li Литий 6,94|4 Be Бериллий 9,012|5 B Бор 10,81|6 C Көміртек 12,011|7 N Азот 14,007|8 O Оттек 15,999|9 F Фтор 18,998|10 Ne Неон 20,180|11 Na Натрий 22,990|12 Mg Магний 24,305|13 Al Алюминий 26,982|14 Si Кремний 28,086|15 P Фосфор 30,974|16 S Күкірт 32,06|17 Cl Хлор 35,45|18 Ar Аргон 39,948|19 K Калий 39,098|20 Ca Кальций 40,078|21 Sc Скандий 44,956|22 Ti Титан 47,867|23 V Ванадий 50,942|24 Cr Хром 51,996|25 Mn Марганец 54,938|26 Fe Темір 55,845|27 Co Кобальт 58,933|28 Ni Никель 58,693|29 Cu Мыс 63,546|30 Zn Мырыш 65,38|31 Ga Галлий 69,723|32 Ge Германий 72,630|33 As Күшала 74,922|34 Se Селен 78,971|35 Br Бром 79,904|36 Kr Криптон 83,798|37 Rb Рубидий 85,468|38 Sr Стронций 87,62|39 Y Иттрий 88,906|40 Zr Цирконий 91,224|41 Nb Ниобий 92,906|42 Mo Молибден 95,95|43 Tc Технеций [98]|44 Ru Рутений 101,07|45 Rh Родий 102,91|46 Pd Палладий 106,42|47 Ag Күміс 107,87|48 Cd Кадмий 112,41|49 In Индий 114,82|50 Sn Қалайы 118,71|51 Sb Сурьма 121,76|52 Te Теллур 127,60|53 I Иод 126,90|54 Xe Ксенон 131,29|55 Cs Цезий 132,91|56 Ba Барий 137,33|57 La Лантан 138,91|58 Ce Церий 140,12|59 Pr Празеодим 140,91|60 Nd Неодим 144,24|61 Pm Прометий [145]|62 Sm Самарий 150,36|63 Eu Европий 151,96|64 Gd Гадолиний 157,25|65 Tb Тербий 158,93|66 Dy Диспрозий 162,50|67 Ho Гольмий 164,93|68 Er Эрбий 167,26|69 Tm Тулий 168,93|70 Yb Иттербий 173,05|71 Lu Лютеций 174,97|72 Hf Гафний 178,49|73 Ta Тантал 180,95|74 W Вольфрам 183,84|75 Re Рений 186,21|76 Os Осмий 190,23|77 Ir Иридий 192,22|78 Pt Платина 195,08|79 Au Алтын 196,97|80 Hg Сынап 200,59|81 Tl Таллий 204,38|82 Pb Қорғасын 207,2|83 Bi Висмут 208,98|84 Po Полоний [209]|85 At Астат [210]|86 Rn Радон [222]|87 Fr Франций [223]|88 Ra Радий [226]|89 Ac Актиний [227]|90 Th Торий 232,04|91 Pa Протактиний 231,04|92 U Уран 238,03|93 Np Нептуний [237]|94 Pu Плутоний [244]|95 Am Америций [243]|96 Cm Кюрий [247]|97 Bk Берклий [247]|98 Cf Калифорний [251]|99 Es Эйнштейний [252]|100 Fm Фермий [257]|101 Md Менделевий [258]|102 No Нобелий [259]|103 Lr Лоуренсий [266]|104 Rf Резерфордий [267]|105 Db Дубний [268]|106 Sg Сиборгий [269]|107 Bh Борий [270]|108 Hs Хассий [269]|109 Mt Мейтнерий [278]|110 Ds Дармштадтий [281]|111 Rg Рентгений [282]|112 Cn Коперниций [285]|113 Nh Нихоний [286]|114 Fl Флеровий [289]|115 Mc Московий [290]|116 Lv Ливерморий [293]|117 Ts Теннессин [294]|118 Og Оганесон [294]`;

export type Block = "s" | "p" | "d" | "f";
export interface Element { z: number; symbol: string; name: string; mass: string; row: number; col: number; block: Block; period: number; group: number | null }

function place(z: number): { row: number; col: number; block: Block; period: number; group: number | null } {
  if (z === 1) return { row: 1, col: 1, block: "s", period: 1, group: 1 };
  if (z === 2) return { row: 1, col: 18, block: "s", period: 1, group: 18 };
  const starts = [[3, 2], [11, 3], [19, 4], [37, 5], [55, 6], [87, 7]] as const;
  let period = 2;
  let start = 3;
  for (const [s, p] of starts) if (z >= s) { start = s; period = p; }
  const i = z - start;
  if (period <= 3) {
    if (i < 2) return { row: period, col: i + 1, block: "s", period, group: i + 1 };
    const col = i - 2 + 13;
    return { row: period, col, block: "p", period, group: col };
  }
  if (period <= 5) {
    const col = i + 1;
    return { row: period, col, block: col <= 2 ? "s" : col <= 12 ? "d" : "p", period, group: col };
  }
  // periods 6–7 with f-block rows (9, 10)
  if (i < 2) return { row: period, col: i + 1, block: "s", period, group: i + 1 };
  if (i < 17) return { row: period + 3, col: i - 2 + 3, block: "f", period, group: null };
  const col = i - 17 + 4;
  return { row: period, col, block: col <= 12 ? "d" : "p", period, group: col };
}

export const ELEMENTS: Element[] = RAW.split("|").map((chunk) => {
  const [z, symbol, name, mass] = chunk.trim().split(" ");
  return { z: Number(z), symbol, name, mass, ...place(Number(z)) };
});
