/* Kritzel-Icons (eigene Zeichnungen, 200×200).
   Klassen: (keine) = Tintenstrich, wird "gezeichnet" | f = Farbfläche (versetzt)
            k = Tinte gefüllt (Pupille, Punkt) | w = weiß gefüllt | nooff = Fläche ohne Versatz
   Icons mit Parameter: "battery:0.2" (Ladestand), "person:a" / "person:b" (Frisur). */
(function () {
  'use strict';
  const I = {
    euro: `<circle class="f" cx="100" cy="100" r="72"/><circle cx="100" cy="100" r="72"/>
      <path d="M128 66 A44 44 0 1 0 128 134"/><path d="M56 90 H112"/><path d="M56 110 H106"/>`,
    coins: `<path class="f" d="M40 72 A60 18 0 0 1 160 72 V148 A60 18 0 0 1 40 148 Z"/>
      <ellipse cx="100" cy="72" rx="60" ry="18"/><path d="M40 72 V148 M160 72 V148"/>
      <path d="M40 98 A60 18 0 0 0 160 98"/><path d="M40 123 A60 18 0 0 0 160 123"/><path d="M40 148 A60 18 0 0 0 160 148"/>`,
    piggy: `<ellipse class="f" cx="95" cy="112" rx="64" ry="48"/><ellipse cx="95" cy="112" rx="64" ry="48"/>
      <ellipse class="w" cx="160" cy="110" rx="13" ry="16"/><ellipse cx="160" cy="110" rx="13" ry="16"/>
      <path d="M70 70 L80 46 L98 66"/><path d="M80 70 H112"/>
      <path d="M62 152 V170 M88 158 V172 M108 158 V172 M128 152 V170"/>
      <path d="M31 106 C18 100 18 118 28 116"/><circle class="k" cx="122" cy="96" r="5"/>`,
    note: `<rect class="f" x="22" y="58" width="156" height="88" rx="10"/><rect x="22" y="58" width="156" height="88" rx="10"/>
      <circle cx="100" cy="102" r="24"/><path d="M38 76 H54 M146 128 H162"/>`,
    chartUp: `<path class="f" d="M45 145 L80 115 L105 128 L158 66 V165 H45 Z"/>
      <path d="M35 28 V165 H178"/><path d="M45 145 L80 115 L105 128 L158 66"/><path d="M134 62 H162 V90"/>`,
    chartDown: `<path class="f" d="M45 62 L80 95 L105 84 L158 142 V165 H45 Z"/>
      <path d="M35 28 V165 H178"/><path d="M45 62 L80 95 L105 84 L158 142"/><path d="M162 116 V146 H134"/>`,
    calendar: `<rect class="f" x="32" y="48" width="136" height="120" rx="14"/><rect x="32" y="48" width="136" height="120" rx="14"/>
      <path d="M32 86 H168"/><path d="M70 34 V62 M130 34 V62"/>
      <path d="M58 110 H74 M92 110 H108 M126 110 H142 M58 140 H74 M92 140 H108"/>`,
    clock: `<circle class="f" cx="100" cy="100" r="70"/><circle cx="100" cy="100" r="70"/>
      <path d="M100 100 V58"/><path d="M100 100 L132 116"/><path d="M100 36 V46 M164 100 H154 M100 164 V154 M36 100 H46"/>`,
    hourglass: `<path class="f" d="M78 166 Q100 128 122 166 Z"/><path d="M56 34 H144 M56 166 H144"/>
      <path d="M68 34 Q68 84 100 100 Q132 84 132 34"/><path d="M68 166 Q68 116 100 100 Q132 116 132 166"/>`,
    phone: `<rect class="f" x="58" y="22" width="84" height="156" rx="16"/><rect x="58" y="22" width="84" height="156" rx="16"/>
      <path d="M88 40 H112"/><rect x="70" y="54" width="60" height="90" rx="4" class="thin"/><circle class="k" cx="100" cy="160" r="6"/>`,
    battery: (lvl) => {
      const L = Math.max(0, Math.min(1, isNaN(lvl) ? 0.7 : lvl));
      const red = L <= 0.25;
      return `<rect class="f nooff" style="${red ? 'fill:var(--redmk)' : ''}" x="40" y="80" width="${(108 * L).toFixed(1)}" height="42" rx="5"/>
        <rect x="28" y="68" width="132" height="66" rx="12"/><path d="M160 86 H172 V116 H160"/>`;
    },
    plug: `<path class="f" d="M64 62 H136 V96 Q136 128 100 128 Q64 128 64 96 Z"/><path d="M80 28 V62 M120 28 V62"/>
      <path d="M64 62 H136 V96 Q136 128 100 128 Q64 128 64 96 Z"/><path d="M100 128 V150 Q100 174 128 174 H172"/>`,
    bolt: `<path class="f" d="M112 22 L52 112 H96 L84 178 L148 84 H104 Z"/><path d="M112 22 L52 112 H96 L84 178 L148 84 H104 Z"/>`,
    brain: `<path class="f" d="M100 46 C80 30 48 40 50 66 C30 72 30 102 46 110 C36 132 56 152 76 146 C86 162 100 156 100 150 C100 156 114 162 124 146 C144 152 164 132 154 110 C170 102 170 72 150 66 C152 40 120 30 100 46 Z"/>
      <path d="M100 46 C80 30 48 40 50 66 C30 72 30 102 46 110 C36 132 56 152 76 146 C86 162 100 156 100 150"/>
      <path d="M100 46 C120 30 152 40 150 66 C170 72 170 102 154 110 C164 132 144 152 124 146 C114 162 100 156 100 150"/>
      <path d="M100 46 V150"/><path d="M68 78 Q84 72 88 88 M60 112 Q76 114 82 100 M132 78 Q116 72 112 88 M140 112 Q124 114 118 100"/>`,
    bulb: `<path class="f" d="M100 26 C68 26 46 50 46 80 C46 102 60 114 70 126 V140 H130 V126 C140 114 154 102 154 80 C154 50 132 26 100 26 Z"/>
      <path d="M100 26 C68 26 46 50 46 80 C46 102 60 114 70 126 V140 H130 V126 C140 114 154 102 154 80 C154 50 132 26 100 26 Z"/>
      <path d="M74 154 H126 M80 170 H120"/><path d="M86 110 Q100 86 114 110"/>`,
    box: `<path class="f" d="M100 40 L166 70 V142 L100 172 L34 142 V70 Z"/>
      <path d="M100 40 L166 70 L100 100 L34 70 Z"/><path d="M34 70 V142 L100 172 V100"/><path d="M166 70 V142 L100 172"/>
      <path d="M67 55 L133 85 V112"/>`,
    sms: `<path class="f" d="M48 42 H152 Q172 42 172 62 V112 Q172 132 152 132 H88 L56 160 V132 H48 Q28 132 28 112 V62 Q28 42 48 42 Z"/>
      <path d="M48 42 H152 Q172 42 172 62 V112 Q172 132 152 132 H88 L56 160 V132 H48 Q28 132 28 112 V62 Q28 42 48 42 Z"/>
      <path d="M56 72 H144 M56 100 H118"/>`,
    link: `<path d="M90 110 L70 130 A22 22 0 0 1 39 99 L63 75 A22 22 0 0 1 94 75"/>
      <path d="M110 90 L130 70 A22 22 0 0 1 161 101 L137 125 A22 22 0 0 1 106 125"/><path d="M80 120 L120 80"/>`,
    warning: `<path class="f" d="M100 28 L176 160 H24 Z"/><path d="M100 28 L176 160 H24 Z"/>
      <path d="M100 74 V118"/><circle class="k" cx="100" cy="140" r="7"/>`,
    lock: `<rect class="f" x="48" y="88" width="104" height="84" rx="14"/><rect x="48" y="88" width="104" height="84" rx="14"/>
      <path d="M70 88 V64 A30 30 0 0 1 130 64 V88"/><circle cx="100" cy="122" r="9"/><path d="M100 131 V148"/>`,
    search: `<circle class="f" cx="86" cy="86" r="48"/><circle cx="86" cy="86" r="48"/><path d="M121 121 L166 166"/>
      <path d="M62 74 Q70 58 86 56" class="thin"/>`,
    check: `<path d="M42 104 L84 146 L162 56"/>`,
    cross: `<path d="M56 56 L144 144 M144 56 L56 144"/>`,
    checkCircle: `<circle class="f" cx="100" cy="100" r="72"/><circle cx="100" cy="100" r="72"/><path d="M64 102 L90 128 L138 74"/>`,
    crossCircle: `<circle class="f" cx="100" cy="100" r="72" style="fill:var(--redmk)"/><circle cx="100" cy="100" r="72"/><path d="M72 72 L128 128 M128 72 L72 128"/>`,
    book: `<path class="f" d="M100 60 C80 45 45 45 30 52 V150 C45 143 80 143 100 158 C120 143 155 143 170 150 V52 C155 45 120 45 100 60 Z"/>
      <path d="M100 60 C80 45 45 45 30 52 V150 C45 143 80 143 100 158 C120 143 155 143 170 150 V52 C155 45 120 45 100 60 Z"/>
      <path d="M100 60 V158"/><path d="M48 78 Q68 72 86 80 M48 104 Q68 98 86 106 M114 80 Q132 72 152 78 M114 106 Q132 98 152 104" class="thin"/>`,
    pencil: `<path class="f" d="M52 148 L132 68 L152 88 L72 168 Z"/><path d="M52 148 L132 68 L152 88 L72 168 Z"/>
      <path d="M52 148 L40 180 L72 168"/><path d="M120 80 L140 100"/>`,
    robot: `<rect class="f" x="46" y="62" width="108" height="88" rx="20"/><rect x="46" y="62" width="108" height="88" rx="20"/>
      <circle cx="78" cy="100" r="11"/><circle cx="122" cy="100" r="11"/><path d="M80 128 H120"/>
      <path d="M100 62 V40"/><circle class="k" cx="100" cy="32" r="8"/><path d="M46 92 H34 V122 H46 M154 92 H166 V122 H154"/>`,
    camera: `<rect class="f" x="28" y="62" width="144" height="98" rx="16"/><rect x="28" y="62" width="144" height="98" rx="16"/>
      <path d="M62 62 V48 H96 V62"/><circle cx="104" cy="111" r="32"/><circle cx="104" cy="111" r="14" class="thin"/>`,
    image: `<rect class="f" x="28" y="44" width="144" height="112" rx="10"/><rect x="28" y="44" width="144" height="112" rx="10"/>
      <path d="M38 144 L80 96 L106 122 L126 102 L162 144"/><circle cx="140" cy="76" r="13"/>`,
    eye: `<path class="f" d="M22 100 Q100 28 178 100 Q100 172 22 100 Z"/><path d="M22 100 Q100 28 178 100 Q100 172 22 100 Z"/>
      <circle class="w" cx="100" cy="100" r="28"/><circle cx="100" cy="100" r="28"/><circle class="k" cx="100" cy="100" r="12"/>`,
    person: (v) => {
      const hair = v === 'a'
        ? `<path d="M74 58 Q78 28 102 30 Q128 30 128 60"/><path d="M127 46 Q150 52 146 82"/>`
        : v === 'b'
          ? `<path d="M74 54 L82 36 L90 48 L98 32 L106 46 L114 32 L120 48 L128 40 L126 58"/>`
          : '';
      return `<path class="f" d="M50 172 Q50 108 100 108 Q150 108 150 172 Z"/><circle class="w" cx="100" cy="62" r="28"/>
        <circle cx="100" cy="62" r="28"/><path d="M50 172 Q50 108 100 108 Q150 108 150 172"/>${hair}
        <circle class="k" cx="91" cy="62" r="4"/><circle class="k" cx="111" cy="62" r="4"/><path d="M92 76 Q100 82 108 76" class="thin"/>`;
    },
    people: `<circle class="f" cx="100" cy="66" r="24"/><circle cx="100" cy="66" r="24"/><path d="M64 160 Q64 104 100 104 Q136 104 136 160"/>
      <circle cx="46" cy="84" r="18"/><path d="M18 164 Q18 118 46 118 Q66 118 72 132"/>
      <circle cx="154" cy="84" r="18"/><path d="M182 164 Q182 118 154 118 Q134 118 128 132"/>`,
    anchor: `<circle cx="100" cy="40" r="15"/><path d="M100 55 V166"/><path d="M68 82 H132"/>
      <path d="M40 120 Q48 166 100 166 Q152 166 160 120"/><path d="M28 132 L40 116 L54 128 M172 132 L160 116 L146 128"/>`,
    wheel: `<circle class="f" cx="100" cy="94" r="70"/><circle cx="100" cy="94" r="70"/>
      <path d="M100 24 V164 M39 59 L161 129 M39 129 L161 59"/><circle class="k" cx="100" cy="94" r="9"/>
      <path d="M82 176 L100 164 L118 176 M68 178 H132"/><path d="M92 6 H108 L100 22 Z"/>`,
    tag: `<path class="f" d="M30 100 L96 34 H164 V102 L98 168 Z"/><path d="M30 100 L96 34 H164 V102 L98 168 Z"/>
      <circle cx="138" cy="62" r="10"/><path d="M78 118 L114 82" class="thin"/>`,
    cart: `<path class="f" d="M60 68 H170 L152 128 H74 Z"/><path d="M22 42 H48 L74 128 H152 L170 68 H58"/>
      <circle cx="84" cy="156" r="11"/><circle cx="142" cy="156" r="11"/>`,
    house: `<path class="f" d="M40 96 L100 40 L160 96 V168 H40 Z"/><path d="M40 96 L100 40 L160 96 V168 H40 Z"/>
      <path d="M84 168 V126 H116 V168"/><path d="M130 66 V44 H146 V80"/>`,
    gift: `<rect class="f" x="40" y="86" width="120" height="82" rx="6"/><rect x="40" y="86" width="120" height="82" rx="6"/>
      <rect x="32" y="64" width="136" height="24" rx="6"/><path d="M100 64 V168"/>
      <path d="M100 64 C82 34 58 54 100 64 C142 54 118 34 100 64"/>`,
    percent: `<circle class="f" cx="64" cy="64" r="22"/><circle class="f" cx="136" cy="136" r="22"/>
      <circle cx="64" cy="64" r="22"/><circle cx="136" cy="136" r="22"/><path d="M148 44 L52 156"/>`,
    target: `<circle class="f" cx="96" cy="104" r="70"/><circle cx="96" cy="104" r="70"/><circle cx="96" cy="104" r="44"/>
      <circle class="k" cx="96" cy="104" r="14"/><path d="M96 104 L160 40"/><path d="M142 36 L162 38 L164 58"/>`,
    flame: `<path class="f" d="M100 24 C130 70 160 92 150 132 C143 160 122 176 100 176 C78 176 57 160 50 132 C42 96 74 86 80 56 C94 76 96 90 100 96 C106 76 112 56 100 24 Z"/>
      <path d="M100 24 C130 70 160 92 150 132 C143 160 122 176 100 176 C78 176 57 160 50 132 C42 96 74 86 80 56 C94 76 96 90 100 96 C106 76 112 56 100 24 Z"/>
      <path d="M100 176 C84 170 80 150 92 136 C96 146 104 146 104 130 C118 144 120 166 100 176" class="thin"/>`,
    snow: `<path d="M100 26 V174 M36 63 L164 137 M36 137 L164 63"/>
      <path d="M84 36 L100 52 L116 36 M84 164 L100 148 L116 164 M38 84 L60 90 L54 68 M162 116 L140 110 L146 132 M38 116 L60 110 L54 132 M162 84 L140 90 L146 68"/>`,
    thermo: `<circle class="f nooff" cx="100" cy="146" r="20" style="fill:var(--redmk)"/>
      <path d="M86 40 A14 14 0 0 1 114 40 V122 A30 30 0 1 1 86 122 Z"/><path d="M100 146 V70" style="stroke:var(--red);stroke-width:12"/>`,
    board: `<rect class="f" x="26" y="34" width="148" height="100" rx="6"/><rect x="26" y="34" width="148" height="100" rx="6"/>
      <path d="M60 134 L44 176 M140 134 L156 176"/><path d="M48 70 Q62 54 76 70 T104 70 M48 100 H120" class="thin"/>`,
    star: `<path class="f" d="M100 24 L121 74 L174 78 L133 112 L146 164 L100 136 L54 164 L67 112 L26 78 L79 74 Z"/>
      <path d="M100 24 L121 74 L174 78 L133 112 L146 164 L100 136 L54 164 L67 112 L26 78 L79 74 Z"/>`,
    heart: `<path class="f" d="M100 168 C40 124 22 94 30 66 C38 38 76 32 100 62 C124 32 162 38 170 66 C178 94 160 124 100 168 Z"/>
      <path d="M100 168 C40 124 22 94 30 66 C38 38 76 32 100 62 C124 32 162 38 170 66 C178 94 160 124 100 168 Z"/>`,
    bank: `<path class="f" d="M28 76 L100 34 L172 76 Z"/><path d="M28 76 L100 34 L172 76 Z"/>
      <path d="M50 88 V148 M84 88 V148 M116 88 V148 M150 88 V148"/><path d="M34 156 H166 M26 172 H174"/>`,
    card: `<rect class="f" x="26" y="52" width="148" height="96" rx="14"/><rect x="26" y="52" width="148" height="96" rx="14"/>
      <path d="M26 80 H174"/><rect x="46" y="100" width="30" height="22" rx="4" class="thin"/><path d="M98 126 H152" class="thin"/>`,
    shield: `<path class="f" d="M100 26 L160 50 V100 C160 136 134 160 100 174 C66 160 40 136 40 100 V50 Z"/>
      <path d="M100 26 L160 50 V100 C160 136 134 160 100 174 C66 160 40 136 40 100 V50 Z"/><path d="M72 102 L94 124 L130 82"/>`,
    moon: `<path class="f" d="M120 32 A68 68 0 1 0 168 124 A54 54 0 1 1 120 32 Z"/><path d="M120 32 A68 68 0 1 0 168 124 A54 54 0 1 1 120 32 Z"/>
      <path d="M150 40 L156 52 L168 54 L158 62 L160 74 L150 68 L140 74 L142 62 L132 54 L144 52 Z" class="thin"/>`,
    medal: `<path d="M70 22 L90 86 M130 22 L110 86 M70 22 H92 L100 50 L108 22 H130"/>
      <circle class="f" cx="100" cy="124" r="44"/><circle cx="100" cy="124" r="44"/>
      <path d="M100 100 L107 116 L124 117 L111 128 L115 145 L100 136 L85 145 L89 128 L76 117 L93 116 Z" class="thin"/>`,
    question: `<path d="M64 70 Q64 32 100 32 Q138 32 138 66 Q138 94 102 104 V128"/><circle class="k" cx="102" cy="160" r="9"/>`,
    exclaim: `<path d="M100 32 V124"/><circle class="k" cx="100" cy="158" r="10"/>`,
    sun: `<circle class="f" cx="100" cy="100" r="38"/><circle cx="100" cy="100" r="38"/>
      <path d="M100 22 V42 M100 158 V178 M22 100 H42 M158 100 H178 M45 45 L59 59 M141 141 L155 155 M155 45 L141 59 M59 141 L45 155"/>`,
    trash: `<path class="f" d="M58 62 H142 L132 172 H68 Z"/><path d="M58 62 H142 L132 172 H68 Z"/>
      <path d="M44 62 H156 M84 62 V44 H116 V62"/><path d="M86 88 V148 M114 88 V148" class="thin"/>`,
    call: `<path class="f" d="M56 34 H84 L96 72 L78 84 Q94 116 116 122 L128 104 L166 116 V144 Q166 166 142 166 Q58 160 40 62 Q38 34 56 34 Z"/>
      <path d="M56 34 H84 L96 72 L78 84 Q94 116 116 122 L128 104 L166 116 V144 Q166 166 142 166 Q58 160 40 62 Q38 34 56 34 Z"/>`,
    scale: `<path d="M100 30 V164 M62 166 H138 M36 58 H164"/><path class="f" d="M14 110 H66 L40 58 Z"/><path class="f" d="M134 110 H186 L160 58 Z"/>
      <path d="M40 58 L14 110 H66 Z"/><path d="M160 58 L134 110 H186 Z"/><circle class="k" cx="100" cy="30" r="8"/>`,
    stopwatch: `<circle class="f" cx="100" cy="112" r="62"/><circle cx="100" cy="112" r="62"/><path d="M86 32 H114 M100 32 V50"/>
      <path d="M100 112 V76"/><path d="M146 58 L158 46"/>`,
    paper: `<path class="f" d="M50 24 H124 L152 52 V176 H50 Z"/><path d="M50 24 H124 L152 52 V176 H50 Z"/><path d="M124 24 V52 H152"/>
      <path d="M70 82 H130 M70 108 H130 M70 134 H112" class="thin"/>`,
    blank: `<path class="f" d="M50 24 H124 L152 52 V176 H50 Z"/><path d="M50 24 H124 L152 52 V176 H50 Z"/><path d="M124 24 V52 H152"/>`,
    child: `<circle class="w" cx="100" cy="70" r="26"/><circle cx="100" cy="70" r="26"/><path class="f" d="M62 170 Q62 116 100 116 Q138 116 138 170 Z"/>
      <path d="M62 170 Q62 116 100 116 Q138 116 138 170"/><path d="M76 56 Q80 34 100 36 Q122 34 124 56"/>
      <circle class="k" cx="91" cy="72" r="4"/><circle class="k" cx="109" cy="72" r="4"/><path d="M92 84 Q100 90 108 84" class="thin"/>`,
    speech: `<path class="f" d="M100 34 C150 34 176 58 176 88 C176 118 150 140 104 140 L60 170 L70 134 C40 126 24 108 24 88 C24 58 50 34 100 34 Z"/>
      <path d="M100 34 C150 34 176 58 176 88 C176 118 150 140 104 140 L60 170 L70 134 C40 126 24 108 24 88 C24 58 50 34 100 34 Z"/>`,
    bell: `<path class="f" d="M100 34 C70 34 56 58 56 88 V118 L40 140 H160 L144 118 V88 C144 58 130 34 100 34 Z"/>
      <path d="M100 34 C70 34 56 58 56 88 V118 L40 140 H160 L144 118 V88 C144 58 130 34 100 34 Z"/><path d="M100 22 V34"/>
      <path d="M84 152 Q100 172 116 152"/>`,
    plus: `<path d="M100 40 V160 M40 100 H160"/>`,
    arrowR: `<path d="M30 104 Q90 92 160 100"/><path d="M128 72 L164 100 L126 128"/>`,
    sparkle: `<path d="M100 26 Q106 94 174 100 Q106 106 100 174 Q94 106 26 100 Q94 94 100 26 Z"/>`,
    basket: `<path class="f" d="M30 84 H170 L150 166 H50 Z"/><path d="M30 84 H170 L150 166 H50 Z"/><path d="M62 84 L92 36 M138 84 L108 36"/>
      <path d="M70 108 L78 146 M100 108 V146 M130 108 L122 146" class="thin"/>`,
  };

  function svgFor(name, opts) {
    opts = opts || {};
    const [base, param] = String(name).split(':');
    let src = I[base];
    if (!src) { (window.__warnings = window.__warnings || []).push('Unbekanntes Icon: ' + name); src = I.question; }
    if (typeof src === 'function') src = src(param === undefined ? undefined : (isNaN(+param) ? param : +param));
    const tmp = document.createElement('div');
    tmp.innerHTML = `<svg viewBox="0 0 200 200" class="doodle ink">${src}</svg>`;
    const svg = tmp.firstChild;
    svg.querySelectorAll('*').forEach(el => {
      const c = el.getAttribute('class') || '';
      if (/\b(f|k|w)\b/.test(c)) return;
      el.setAttribute('class', ('s ' + c).trim());
      el.setAttribute('pathLength', '1');
    });
    if (opts.size) { svg.setAttribute('width', opts.size); svg.setAttribute('height', opts.size); }
    if (opts.color) svg.style.setProperty('--fc', opts.color);
    return svg;
  }

  window.ICONS = I;
  window.iconSvg = svgFor;
})();
