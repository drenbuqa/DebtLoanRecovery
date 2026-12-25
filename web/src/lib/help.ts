/**
 * Help texts shown by the "?" button (components/layout/Help.tsx).
 *
 * Rules when editing:
 *  - Say only what the website really does. When a screen or a rule changes, change the text here too.
 *  - Button and field names are written exactly as on screen, between ** ** (shown in bold).
 *  - `roles` limits a question to those roles; without it everyone sees it.
 *  - `phone` replaces text, steps or list on phones, where the screens look different.
 *  - `img` is one or more pictures (public/help/ and public/help/phone/), taken with
 *    scripts/help-screenshots.mjs (made-up data only). The numbers on a picture match the steps.
 *  - `show` names the control the "Trego në faqe" button rings on the real page (first one found).
 */

export type Role = "ADMIN" | "MANAGER" | "OFFICER" | "VIEWER";

export interface HelpBody {
  text?: string;
  steps?: string[];
  list?: string[];
}

export interface HelpTopic extends HelpBody {
  q: string;
  phone?: HelpBody;
  img?: string | string[];
  show?: string[];
  roles?: Role[];
}

export interface HelpPage {
  /** A page only some roles can use: others get the general help. */
  roles?: Role[];
  title: string;
  intro: string;
  topics: HelpTopic[];
}

const WRITERS: Role[] = ["ADMIN", "MANAGER", "OFFICER"];
const LEADS: Role[] = ["ADMIN", "MANAGER"];
const ADMIN: Role[] = ["ADMIN"];
const MANAGER: Role[] = ["MANAGER"];
const OFFICER: Role[] = ["OFFICER"];
const VIEWER: Role[] = ["VIEWER"];

const DAILY_PAGES = [
  "**Ballina**: çfarë ka rëndësi sot.",
  "**Klientët**: të gjithë klientët dhe kë duhet ta ndiqni.",
  "**Aktivitetet**: telefonatat, vizitat dhe shënimet.",
  "**Pagesat**: paratë e arkëtuara.",
  "**Marrëveshjet**: planet me këste.",
  "**Juridike**: procedimet gjyqësore.",
];
const REPORT_PAGES = [
  "**Institucione**: bankat dhe borxhi për secilën.",
  "**Raporte**: shkarkime në Excel.",
  "**Analitikë** dhe **Performanca**: grafikë dhe rezultate.",
  "**Udhëzime**: manualet e kompanisë.",
];
const MORE_ON_PHONE = "Faqet e përditshme janë poshtë ekranit; të tjerat te **Më shumë**.";

// ── Shown at the bottom of every page ────────────────────────────────────────

export const GENERAL_TOPICS: HelpTopic[] = [
  {
    q: "Ku gjendet secila faqe?",
    roles: ADMIN,
    list: [
      ...DAILY_PAGES, ...REPORT_PAGES,
      "**Monitorimi**: puna e çdo zyrtari dhe regjistri i auditimit.",
      "**Pushimet**: aprovimi i kërkesave dhe ditët e stafit.",
      "**Përdoruesit**, **Zyret**, **Import**: administrimi.",
    ],
    phone: { text: MORE_ON_PHONE },
    img: "menu",
  },
  {
    q: "Ku gjendet secila faqe?",
    roles: MANAGER,
    list: [
      ...DAILY_PAGES, ...REPORT_PAGES,
      "**Monitorimi**: puna e zyrtarëve të zyrës suaj.",
      "**Pushimet**: kërkesat tuaja për pushim.",
      "**Përdoruesit**: lista e stafit.",
    ],
    phone: { text: MORE_ON_PHONE },
    img: "menu",
  },
  {
    q: "Ku gjendet secila faqe?",
    roles: OFFICER,
    list: [...DAILY_PAGES, ...REPORT_PAGES, "**Pushimet**: kërkesat tuaja për pushim."],
    phone: { text: MORE_ON_PHONE },
    img: "menu",
  },
  {
    q: "Ku gjendet secila faqe?",
    roles: VIEWER,
    list: [...DAILY_PAGES, ...REPORT_PAGES],
    phone: { text: MORE_ON_PHONE },
    img: "menu",
  },
  {
    q: "Çfarë mund të bëj me rolin tim?",
    roles: ADMIN,
    text: "Gjithçka: klientët e të gjitha zyrave, përdoruesit, importin, fshirjen e aktiviteteve dhe klientëve, dhe aprovimin e pushimeve.",
  },
  {
    q: "Çfarë mund të bëj me rolin tim?",
    roles: MANAGER,
    list: [
      "Shihni dhe punoni me klientët e **zyrës suaj**.",
      "Regjistroni klientë, aktivitete, pagesa, marrëveshje dhe procedime.",
      "Ndryshoni zyrtarin ose borxhin e një klienti; ndryshoni ose fshini pagesa.",
      "Nuk mund të shtoni përdorues, të importoni apo të aprovoni pushime: këto i bën administratori.",
    ],
  },
  {
    q: "Çfarë mund të bëj me rolin tim?",
    roles: OFFICER,
    list: [
      "Punoni me **klientët tuaj**; me kërkim gjeni çdo klient në DLR.",
      "Regjistroni aktivitete, pagesa, marrëveshje dhe procedime; ndryshoni statusin e klientit; ngarkoni dokumente.",
      "Për të regjistruar klient të ri, për të ndryshuar zyrtarin ose për të ndrequr një pagesë, drejtohuni menaxherit ose administratorit.",
    ],
  },
  {
    q: "Çfarë mund të bëj me rolin tim?",
    roles: VIEWER,
    text: "Vetëm shikim dhe shkarkim raportesh. Nuk mund të regjistroni apo ndryshoni asgjë.",
  },
  {
    q: "Si ta gjej një klient?",
    steps: [
      "Klikoni kutinë e kërkimit lart. Te faqja e klientit fillimisht klikoni **← Klientët**.",
      "Shkruani të paktën 2 shkronja: emrin, mbiemrin, numrin e kredisë së bankës ose numrin personal.",
      "Klikoni klientin, ose shtypni **Enter** për të hapur rezultatin e parë.",
    ],
    text: "Nuk ka rëndësi nëse shkruani ë/e ose ç/c. Kërkimi gjen çdo klient në DLR, edhe të zyrtarëve të tjerë. Te çdo rezultat shihet **Zyrtari** që e ka. Mund të shtypni **/** për të shkuar direkt te kërkimi.",
    phone: {
      steps: [
        "Prekni ikonën e kërkimit lart. Te faqja e klientit fillimisht kthehuni mbrapa me shigjetën.",
        "Shkruani të paktën 2 shkronja: emrin, mbiemrin, numrin e kredisë ose numrin personal.",
        "Prekni klientin.",
      ],
      text: "Kërkimi gjen çdo klient në DLR, edhe të zyrtarëve të tjerë.",
    },
    img: "search",
    show: ["css:[data-global-search]", "Kërko klient"],
  },
  {
    q: "Çfarë tregon zilja e njoftimeve?",
    list: [
      "Kur ju caktohet një klient i ri.",
      "Kur një premtim pagese kalon afatin pa u paguar.",
      "Kur dështon një marrëveshje.",
      "Përgjigjen për kërkesat tuaja të pushimit.",
    ],
    text: "Klikoni njoftimin për të shkuar direkt te klienti ose te kërkesa.",
    img: "notifications",
    show: ["Njoftimet"],
  },
  {
    q: "Si funksionon filtri Periudha?",
    text: "Butoni me datë (p.sh. **Ky muaj**) zgjedh kohën për të cilën shihni të dhënat. Zgjidhni një periudhë të gatshme, ose dy data. Nëse diçka mungon në listë, shikoni së pari periudhën.",
  },
  {
    q: "Si ta ndryshoj fjalëkalimin?",
    steps: [
      "Në menunë majtas klikoni **Cilësimet**.",
      "Shkruani **Fjalëkalimi Aktual** dhe dy herë fjalëkalimin e ri (së paku 8 shenja, me një shkronjë të madhe dhe një numër).",
      "Klikoni **Përditëso Fjalëkalimin**.",
    ],
    phone: {
      steps: [
        "Prekni **Më shumë**, pastaj emrin tuaj lart.",
        "Shkruani **Fjalëkalimi Aktual** dhe dy herë fjalëkalimin e ri (së paku 8 shenja, me një shkronjë të madhe dhe një numër).",
        "Prekni **Përditëso Fjalëkalimin**.",
      ],
    },
    text: "Nëse e keni harruar fjalëkalimin, administratori ju vendos një të ri.",
  },
  {
    q: "Pse më nxjerr jashtë sistemi?",
    text: "Për siguri, pas 30 minutash pa përdorim dilni vetë nga sistemi. 5 minuta para shfaqet një paralajmërim: klikoni **Vazhdoni** që të qëndroni.",
  },
  {
    q: "Si ta përdor në telefon?",
    text: "Menuja është poshtë: **Ballina**, **Klientët**, **Aktivitete**, **Pagesat** dhe **Më shumë** (aty janë faqet e tjera). Butoni vjollcë poshtë djathtas shton diçka të re, p.sh. **Klient i Ri**. Filtrat janë butonat nën kërkim, kurse **⋯** ose **⋮** hap veprimet si ndryshimi dhe fshirja.",
  },
];

// ── One entry per page ───────────────────────────────────────────────────────

export const HELP: Record<string, HelpPage> = {
  "/dashboard": {
    title: "Ballina",
    intro: "Pamja e parë e ditës: numrat kryesorë dhe klientët që kërkojnë vëmendje. Klikoni një rresht për ta hapur klientin.",
    topics: [
      {
        q: "Nga t'ia filloj ditën?",
        roles: OFFICER,
        steps: [
          "Kontaktoni klientët te **Ndjekje Sot**.",
          "Pastaj ata te **Premtime me Vonesë**.",
          "Para se të skadojë, kujtojini premtimin atyre te **Premtime Afër Skadencës**.",
          "Pas çdo kontakti hapni klientin dhe regjistroni aktivitetin.",
        ],
        phone: {
          steps: [
            "Kontaktoni klientët te **Ndjekje Sot**.",
            "Pastaj te **Premtimet**, skeda **Me vonesë**.",
            "Para se të skadojë, kujtojini premtimin atyre te **Brenda 7 ditëve**.",
            "Pas çdo kontakti hapni klientin dhe regjistroni aktivitetin.",
          ],
        },
        img: "dashboard-officer",
      },
      {
        q: "Çfarë shoh në këtë faqe?",
        roles: OFFICER,
        list: [
          "**Ndjekje Sot**: klientët që duhet t'i kontaktoni sot.",
          "**Premtime me Vonesë**: premtimi ka kaluar 1 deri në 30 ditë pa u paguar.",
          "**Premtime të Thyera**: premtimi ka kaluar më shumë se 30 ditë pa u paguar.",
          "**Premtime Afër Skadencës**: premtimet që skadojnë brenda 7 ditëve.",
          "**Raporte**: shkarkoni listën e klientëve tuaj dhe aktivitetet e muajit në Excel.",
        ],
        phone: {
          list: [
            "**Ndjekje Sot**: klientët që duhet t'i kontaktoni sot.",
            "**Me vonesë**: premtimi ka kaluar 1 deri në 30 ditë pa u paguar.",
            "**Të thyera**: premtimi ka kaluar më shumë se 30 ditë pa u paguar.",
            "**Brenda 7 ditëve**: premtimet që skadojnë së shpejti.",
            "**Raporte**: shkarkoni listën e klientëve tuaj dhe aktivitetet e muajit në Excel.",
          ],
        },
      },
      {
        q: "Çfarë shoh në këtë faqe?",
        roles: LEADS,
        list: [
          "Lart: portofoli, shuma e arkëtuar këtë muaj, klientët aktivë dhe këstet me vonesë.",
          "Aktivitetet e fundit (tuajat ose të ekipit), **Premtime me Vonesë** dhe **Pagesat e Fundit**.",
          "**Raporte**: shkarkime të shpejta në Excel.",
        ],
        phone: {
          list: [
            "Lart: portofoli, shuma e arkëtuar këtë muaj, klientët aktivë dhe këstet me vonesë.",
            "Skedat **Me vonesë**, **Aktivitetet** dhe **Pagesat**.",
            "**Klientë sipas zyrës** dhe **Raporte** për shkarkime në Excel.",
          ],
        },
        img: "dashboard-admin",
      },
      {
        q: "Si ta kontrolloj punën çdo ditë?",
        roles: LEADS,
        steps: [
          "Këtu shikoni **Premtime me Vonesë** dhe pagesat e fundit.",
          "Te **Monitorimi** shikoni kush ka shumë premtime të vonuara ose pak aktivitete.",
          "Te **Performanca** krahasoni arkëtimet e muajit me muajin e kaluar.",
        ],
      },
      {
        q: "Cilët të dhëna shoh?",
        roles: MANAGER,
        text: "Numrat dhe listat janë të zyrës suaj. Kujdes te shkarkimet: **Klientët e Zyrës**, pagesat dhe aktivitetet e muajit nxjerrin vetëm klientët dhe veprimet tuaja personale. **Klientët me Vonesë** nxjerr gjithë zyrën.",
      },
      {
        q: "Çfarë shoh në këtë faqe?",
        roles: VIEWER,
        text: "Borxhin aktual, shumën e arkëtuar këtë muaj, klientët aktivë, klientët në juridik dhe ndarjen sipas zyrave. Roli juaj është vetëm për shikim.",
      },
    ],
  },

  "/cases": {
    title: "Klientët",
    intro: "Lista e klientëve. Nga këtu hapni një klient dhe shihni kë duhet ta ndiqni.",
    topics: [
      {
        q: "Çfarë tregon secila skedë?",
        list: [
          "**Të gjitha**: të gjithë klientët.",
          "**Ndjekja e Radhës**: klientët me datë ndjekjeje (datën që e keni caktuar pas një kontakti).",
          "**Premtimet**: premtimet që ende nuk kanë skaduar.",
          "**Vonesat**: premtimi ka kaluar 1 deri në 30 ditë pa u paguar.",
          "**Dështimet**: premtimi ka kaluar më shumë se 30 ditë pa u paguar.",
          "**Sinjal 90+**: klientë aktivë pa asnjë aktivitet dhe pa pagesë 90 ditë.",
          "**Joaktive**: klientë të mbyllur, të pezulluar, me ankesë ose me aktgjykim.",
        ],
        img: "cases-tabs",
        show: ["Vonesat"],
      },
      {
        q: "Çfarë do të thotë statusi i klientit?",
        list: [
          "**Aktive**: borxhi po ndiqet normalisht.",
          "**Pezulluar**: ndjekja është ndalur përkohësisht.",
          "**Juridike**: rasti ka kaluar në rrugë gjyqësore.",
          "**Mbyllur**: rasti është përfunduar.",
          "**Ankesë**: debitori ka bërë ankesë.",
          "**Aktgjykim**: gjykata ka marrë vendim.",
        ],
        text: "Statusi ndryshohet te faqja e klientit, te **⋯**.",
      },
      {
        q: "Pse nuk e shoh një klient në listë?",
        text: "Skedat **Të gjitha** dhe **Ndjekja e Radhës** tregojnë vetëm këtë muaj, derisa ta ndryshoni **Periudha**. Te **Të gjitha** llogaritet data e aktivitetit ose pagesës së fundit. Për ta gjetur çdo klient, kërkojeni me emër: kërkimi nuk e merr parasysh periudhën.",
      },
      {
        q: "Cilët klientë shoh?",
        roles: OFFICER,
        text: "Në lista vetëm klientët tuaj. Kur kërkoni te skeda **Të gjitha**, gjeni çdo klient në DLR.",
      },
      {
        q: "Cilët klientë shoh?",
        roles: MANAGER,
        text: "Në lista klientët e zyrës suaj. Kur kërkoni te skeda **Të gjitha**, gjeni çdo klient në DLR.",
      },
      {
        q: "Si ta filtroj dhe ta shkarkoj listën?",
        steps: [
          "Zgjidhni **Periudha** ose **Statusi**.",
          "Klikoni **Excel**: shkarkohet lista që po shihni.",
        ],
        img: "cases-filter",
        show: ["Excel"],
      },
      {
        q: "Si të regjistroj një klient të ri?",
        roles: LEADS,
        steps: [
          "Klikoni **Klient i Ri**.",
          "Shkruani numrin personal ose të biznesit dhe klikoni **Kërko**. Nëse personi ekziston, të dhënat plotësohen vetë.",
          "Plotësoni numrin e kredisë, institucionin, emrin, shumën e financuar dhe borxhin aktual.",
          "Te **Detaje Shtesë** shtoni telefonin, adresën dhe zyrtarin.",
          "Klikoni **Regjistro Klientin**.",
        ],
        img: ["cases-new", "cases-new-form"],
        show: ["Klient i Ri"],
      },
      {
        q: "Si të heq një klient nga lista?",
        roles: ADMIN,
        steps: [
          "Kaloni mausin mbi rreshtin e klientit dhe klikoni ikonën e shportës.",
          "Shkruani arsyen dhe klikoni **Hiq Klientin**.",
        ],
        phone: {
          steps: [
            "Hapni klientin, prekni **⋯** lart dhe **Fshi Klientin**.",
            "Shkruani arsyen dhe prekni **Hiq Klientin**.",
          ],
        },
        text: "Klienti nuk shfaqet më, por të dhënat ruhen në sistem.",
      },
    ],
  },

  "/cases/[id]": {
    title: "Faqja e klientit",
    intro: "Gjithçka për një klient: borxhi, kontaktet, aktivitetet, pagesat, marrëveshjet, juridiku dhe dokumentet.",
    topics: [
      {
        q: "Ku janë butonat kryesorë?",
        roles: WRITERS,
        text: "Lart djathtas: **Regjistro Aktivitet**, **Regjistro Pagesën** dhe butoni **⋯** për veprimet e tjera.",
        phone: { text: "Nën borxhin: **Aktivitet**, **Pagesë** dhe **Telefono**. Lart djathtas: **⋯** për veprimet e tjera." },
        img: "case-buttons",
        show: ["Regjistro Aktivitet", "Aktivitet"],
      },
      {
        q: "Si të regjistroj një telefonatë, vizitë ose takim?",
        roles: WRITERS,
        steps: [
          "Klikoni **Regjistro Aktivitet**.",
          "Zgjidhni **Lloji i Aktivitetit** dhe **Rezultati**.",
          "Nëse zgjidhni **Kontaktuar — Pa Premtim**, caktoni **Ndjekja e Radhës** (kur ta kontaktoni sërish).",
          "Shkruani **Shënime**. Janë të detyrueshme.",
          "Nëse morët numër ose adresë të re, shkruajeni në fushën përkatëse.",
          "Klikoni **Regjistro Aktivitet**.",
        ],
        img: ["log-button", "log-form"],
        show: ["Regjistro Aktivitet", "Aktivitet"],
      },
      {
        q: "Cilin rezultat të zgjedh?",
        roles: WRITERS,
        list: [
          "**Nuk Është Përgjigjur** / **Nuk Ishte në Shtëpi**: nuk u folë me askënd. Premtimi dhe data e ndjekjes nuk ndryshojnë.",
          "**Kontaktuar — Pa Premtim**: folët, por nuk premtoi. Duhet të caktoni **Ndjekja e Radhës**.",
          "**Kontaktuar — Me Premtim**: premtoi të paguajë. Shkruani shumën dhe datën.",
          "**Ka Refuzuar**: nuk pranon të paguajë.",
          "**Ka Kundërshtuar Borxhin**: thotë se borxhi nuk është i saktë.",
          "**I/E Ndjerë**: personi ka vdekur.",
        ],
        text: "Te takimet, rezultati quhet **Takim i suksesshëm**, me ose pa premtim.",
      },
      {
        q: "Klienti premtoi të paguajë. Si e regjistroj?",
        roles: WRITERS,
        steps: [
          "Klikoni **Regjistro Aktivitet** dhe zgjidhni llojin (p.sh. **Telefono Huamarresin**).",
          "Te **Rezultati** zgjidhni **Kontaktuar — Me Premtim** (ose zgjidhni llojin **Zotim për Pagesë**).",
          "Shkruani **Shuma e Premtimit** dhe **Data e Premtimit**. Data duhet të jetë pas ditës së sotme.",
          "Shkruani shënimin dhe ruajeni.",
        ],
        img: ["log-button", "promise-form"],
        show: ["Regjistro Aktivitet", "Aktivitet"],
      },
      {
        q: "Çfarë ndodh me premtimin?",
        list: [
          "Vlen gjithmonë vetëm premtimi i fundit. Ai i vjetri mbetet në histori.",
          "Kur klienti paguan shumën e premtuar (me datë pas ditës kur u regjistrua premtimi), premtimi quhet i mbajtur dhe klienti del nga lista.",
          "Nëse paguan më pak, premtimi mbetet në listë derisa të plotësohet shuma.",
          "Nëse kalon data pa u paguar, klienti shkon te **Vonesat**, e pas 30 ditësh te **Dështimet**.",
          "Nëse ka marrëveshje, premtimi zë vendin e këstit më të afërt të papaguar; këstet tjera mbeten siç janë.",
        ],
      },
      {
        q: "Çfarë është Ndjekja e Radhës?",
        list: [
          "Data kur duhet ta kontaktoni sërish. E caktoni kur regjistroni telefonatë, vizitë ose takim.",
          "Një datë e re e zëvendëson të vjetrën.",
          "Nëse data kalon, klienti mbetet në listë derisa të regjistroni një aktivitet të ri.",
          "Kur premtimi paguhet i tëri, data hiqet.",
        ],
      },
      {
        q: "Si të regjistroj një pagesë?",
        roles: WRITERS,
        steps: [
          "Klikoni **Regjistro Pagesën**.",
          "Shkruani **Shuma** dhe **Data e Pagesës**. Te **Shënim** mund të shkruani referencën.",
          "Nëse klienti tregoi kur paguan herën tjetër, plotësoni **Pagesa e Ardhshme** (data dhe shuma). Krijohet premtim vetë.",
          "Klikoni **Regjistro Pagesën**. Borxhi zbritet vetë.",
        ],
        img: ["payment-button", "payment-form"],
        show: ["Regjistro Pagesën", "Pagesë"],
      },
      {
        q: "Si të bëj marrëveshje me këste?",
        roles: WRITERS,
        steps: [
          "Klikoni **⋯** dhe pastaj **Krijo Marrëveshje**.",
          "Shkruani **Shuma Totale**, zgjidhni **Këste** (sa muaj) dhe **Data e Fillimit**.",
          "Klikoni **Krijo Marrëveshje**. Këstet llogariten vetë.",
        ],
        img: ["agreement-menu", "agreement-form"],
        show: ["css:button:has(> svg.lucide-ellipsis)", "Veprime"],
      },
      {
        q: "Si të paguaj një këst?",
        roles: WRITERS,
        steps: [
          "Hapni skedën **Marrëveshjet**.",
          "Te kësti përkatës klikoni **Paguaj Këst**.",
        ],
        text: "Regjistrohet pagesa për shumën e plotë të këstit dhe borxhi zbritet vetë. Nëse klienti pagoi një shumë tjetër, përdorni **Regjistro Pagesën**.",
        img: "installments",
        show: ["Paguaj Këst", "Marrëveshjet"],
      },
      {
        q: "Si ta telefonoj klientin ose garantorin?",
        text: "Numrat janë te **Të Dhënat e Debitorit**; garantorët dhe personat tjerë janë te **Kontaktet**.",
        phone: { text: "Prekni **Telefono** dhe zgjidhni numrin: hapet telefonata. Pas saj regjistroni aktivitetin." },
        show: ["Telefono"],
      },
      {
        q: "Si të ndryshoj statusin e klientit?",
        roles: WRITERS,
        steps: [
          "Klikoni **⋯** dhe pastaj **Ndrysho Statusin / Fazën**.",
          "Zgjidhni statusin: Aktive, Pezulluar, Juridike, Mbyllur, Ankesë ose Aktgjykim.",
          "Shkruani arsyen te **Shënim** dhe klikoni **Përditëso**.",
        ],
        img: ["status-menu", "status-form"],
        show: ["css:button:has(> svg.lucide-ellipsis)", "Veprime"],
      },
      {
        q: "Si të ndryshoj zyrtarin, zyrën ose borxhin?",
        roles: LEADS,
        steps: [
          "Klikoni **⋯** dhe pastaj **Ndrysho Detajet e Klientit**.",
          "Bëni ndryshimet dhe klikoni **Ruaj Ndryshimet**.",
        ],
        text: "Zyrtari i ri njoftohet vetë. **Zyrtari Sekondar** është zyrtari i dytë që e sheh klientin.",
        show: ["css:button:has(> svg.lucide-ellipsis)", "Veprime"],
      },
      {
        q: "Si të regjistroj një procedim gjyqësor?",
        roles: WRITERS,
        steps: [
          "Hapni skedën **Juridike** dhe klikoni **Regjistro Procedim**.",
          "Plotësoni **Gjykata**, **Data e Inicimit** dhe **Data e Seancës**. **C.nr.** dhe **P.nr.** nuk janë të detyrueshme.",
          "Klikoni **Regjistro**.",
        ],
        text: "Statusi i klientit nuk ndryshon vetë. Nëse duhet, vendoseni **Juridike** te **⋯**.",
        img: "case-legal",
        show: ["Juridike"],
      },
      {
        q: "Si të ngarkoj një dokument?",
        roles: WRITERS,
        steps: [
          "Hapni skedën **Dokumenta** dhe klikoni **Ngarko**.",
          "Zgjidhni skedarin dhe **Lloji i Dokumentit**, pastaj klikoni **Ngarko**.",
          "Për ta shkarkuar një dokument, klikoni emrin e tij.",
        ],
        text: "Kur regjistroni **Dërgo SMS** ose **Dërgo Letërvërejtje**, mund t'ia bashkëngjitni dokumentin direkt aktivitetit.",
        img: "case-documents",
        show: ["Dokumenta"],
      },
      {
        q: "Si ta shoh ose shkarkoj historinë?",
        steps: [
          "Hapni skedën **Aktivitete**: aktivitetet dhe pagesat bashkë.",
          "Klikoni **Excel** për ta shkarkuar.",
        ],
        text: "Skeda **Pasqyrë** tregon kronologjinë.",
        img: "case-history",
        show: ["Aktivitete"],
      },
      {
        q: "Regjistrova pagesë gabimisht. Si ta rregulloj?",
        roles: LEADS,
        steps: [
          "Hapni skedën **Pagesa**.",
          "Kaloni mausin mbi pagesë dhe klikoni ikonën e shportës.",
          "Shkruani arsyen dhe klikoni **Fshi Pagesën**. Borxhi kthehet si më parë.",
        ],
        text: "Për të ndryshuar shumën ose datën, shkoni te faqja **Pagesat** dhe klikoni ikonën e lapsit.",
        phone: {
          steps: [
            "Hapni skedën **Pagesa**.",
            "Prekni ikonën e shportës te pagesa.",
            "Shkruani arsyen dhe prekni **Fshi Pagesën**. Borxhi kthehet si më parë.",
          ],
          text: "Për të ndryshuar shumën ose datën, shkoni te faqja **Pagesat** dhe prekni **⋮**.",
        },
        img: "case-payments-delete",
        show: ["Pagesa"],
      },
      {
        q: "Regjistrova pagesë gabimisht. Si ta rregulloj?",
        roles: OFFICER,
        text: "Pagesën mund ta ndryshojë ose ta fshijë vetëm menaxheri ose administratori. Njoftojeni njërin prej tyre.",
      },
      {
        q: "Si të korrigjoj një aktivitet të gabuar?",
        roles: ADMIN,
        text: "Te **Pasqyrë** kaloni mausin mbi aktivitet: lapsi e ndryshon, shporta e fshin (kërkohet arsyeja). Nëse fshihet një premtim, kthehet premtimi i mëparshëm.",
        phone: { text: "Prekni **⋯** te aktiviteti, pastaj zgjidhni ndryshimin ose fshirjen (kërkohet arsyeja). Nëse fshihet një premtim, kthehet premtimi i mëparshëm." },
      },
      {
        q: "Çfarë mund të bëj këtu?",
        roles: VIEWER,
        text: "Roli juaj është vetëm për shikim: mund t'i shihni të dhënat, por nuk mund të regjistroni apo ndryshoni asgjë.",
      },
    ],
  },

  "/activities": {
    title: "Aktivitetet",
    intro: "Të gjitha telefonatat, vizitat, takimet, mesazhet, premtimet dhe shënimet e regjistruara. Pagesat janë te faqja Pagesat.",
    topics: [
      {
        q: "Si të gjej një aktivitet?",
        list: [
          "Kërkoni me emër, numër kredie ose një fjalë nga shënimi.",
          "Zgjidhni **Të gjitha**, **Kontakte**, **Vizita & Takime** ose **Premtime**.",
          "Me **Periudha** zgjidhni ditën, javën ose muajin.",
          "Klikoni rreshtin për ta hapur klientin.",
        ],
        phone: {
          list: [
            "Kërkoni me emër, numër kredie ose një fjalë nga shënimi.",
            "Me **Lloji** zgjidhni llojin, me datën zgjidhni periudhën.",
            "Prekni aktivitetin për ta hapur klientin.",
          ],
        },
        img: "activities-filters",
      },
      {
        q: "Si të regjistroj një aktivitet nga këtu?",
        roles: WRITERS,
        steps: [
          "Klikoni **Regjistro Aktivitet**.",
          "Te **Klient** kërkoni me emër ose numër kredie dhe zgjidheni.",
          "Zgjidhni llojin dhe rezultatin, shkruani shënimin.",
          "Klikoni **Regjistro Aktivitetin**.",
        ],
        img: "activities-new",
        show: ["Regjistro Aktivitet"],
      },
      {
        q: "Aktivitetet e kujt shoh?",
        roles: OFFICER,
        text: "Vetëm aktivitetet tuaja. Historinë e plotë të një klienti e shihni te faqja e tij.",
      },
      {
        q: "Si të shoh punën e një zyrtari?",
        roles: LEADS,
        text: "Zgjidhni emrin te filtri **Oficeri**. Butoni **Excel** shkarkon listën sipas filtrave.",
      },
    ],
  },

  "/payments": {
    title: "Pagesat",
    intro: "Regjistri i pagesave. Lart shihni arkëtimet e sotme dhe të muajit.",
    topics: [
      {
        q: "Si të regjistroj një pagesë?",
        roles: WRITERS,
        steps: [
          "Klikoni **Regjistro Pagesë**.",
          "Te **Klienti** kërkoni me emër ose numër kredie dhe zgjidheni.",
          "Shkruani **Shuma** dhe **Data e Pagesës**.",
          "Sipas nevojës plotësoni **Pagesa e Ardhshme** (krijohet premtim).",
          "Klikoni **Regjistro Pagesën**. Borxhi i klientit zbritet vetë.",
        ],
        img: "payments-new",
        show: ["Regjistro Pagesë"],
      },
      {
        q: "Cilat pagesa shoh?",
        roles: OFFICER,
        text: "Pagesat që i keni regjistruar ju. Te **Performanca**, arkëtimi i llogaritet zyrtarit kryesor të klientit, kushdo që e ka regjistruar.",
      },
      {
        q: "Si të gjej dhe të shkarkoj pagesat?",
        text: "Kërkoni me emër ose numër kredie, ose zgjidhni **Periudha**. Butoni **Excel** shkarkon listën.",
        show: ["Excel"],
      },
      {
        q: "Si të ndryshoj ose të fshij një pagesë?",
        roles: LEADS,
        steps: [
          "Kaloni mausin mbi pagesë: lapsi e ndryshon, pastaj klikoni **Ruaj Ndryshimet**.",
          "Ose klikoni shportën, shkruani arsyen dhe klikoni **Fshi Pagesën**.",
        ],
        phone: {
          steps: [
            "Prekni **⋮** te pagesa.",
            "Zgjidhni **Ndrysho pagesën** ose **Fshi pagesën** (kërkohet arsyeja).",
          ],
        },
        text: "Borxhi i klientit përshtatet vetë.",
        img: "payments-edit",
      },
      {
        q: "Regjistrova pagesë gabimisht. Çfarë bëj?",
        roles: OFFICER,
        text: "Vetëm menaxheri ose administratori mund ta ndryshojë ose ta fshijë. Njoftojeni njërin prej tyre.",
      },
    ],
  },

  "/agreements": {
    title: "Marrëveshjet",
    intro: "Planet e pagesës me këste: sa është paguar, kur është kësti tjetër dhe cilat kanë dështuar.",
    topics: [
      {
        q: "Çfarë do të thotë statusi?",
        list: [
          "**Aktive**: këstet po paguhen sipas planit.",
          "**E Dështuar**: një këst ka kaluar afatin pa u paguar. Kthehet në **Aktive** kur paguhen këstet e vonuara.",
          "**E Përfunduar**: është paguar e gjitha.",
        ],
        img: "agreements-tabs",
        show: ["E Dështuar"],
      },
      {
        q: "Si të krijoj një marrëveshje?",
        roles: WRITERS,
        steps: [
          "Klikoni **Marrëveshje e Re**.",
          "Zgjidhni klientin.",
          "Shkruani **Shuma Totale**, **Numri i Kësteve** dhe **Data e Këstit të Parë**.",
          "Klikoni **Krijo Marrëveshjen**.",
        ],
        img: "agreements-new",
        show: ["Marrëveshje e Re"],
      },
      {
        q: "Si të paguaj një këst?",
        roles: WRITERS,
        steps: [
          "Klikoni rreshtin e marrëveshjes. Hapet klienti te skeda **Marrëveshjet**.",
          "Te kësti përkatës klikoni **Paguaj Këst**.",
        ],
      },
    ],
  },

  "/legal": {
    title: "Juridike",
    intro: "Procedimet gjyqësore dhe përmbarimore të klientëve.",
    topics: [
      {
        q: "Pse nuk i shoh të gjitha procedimet?",
        text: "Faqja hapet te skeda **Iniciuar**. Klikoni **Të gjitha** për t'i parë të gjitha, ose zgjidhni **Në Progres**, **Vendim**, **Ekzekutim** ose **Mbyllur**. Filtri **Periudha** shikon datën e inicimit.",
        img: "legal-tabs",
        show: ["Të gjitha"],
      },
      {
        q: "Çfarë do të thotë secili status?",
        list: [
          "**Iniciuar**: procedimi sapo ka filluar.",
          "**Në Progres**: lënda po shqyrtohet.",
          "**Vendim**: është marrë vendimi.",
          "**Ekzekutim**: vendimi po zbatohet.",
          "**Mbyllur**: lënda ka përfunduar.",
        ],
      },
      {
        q: "Çfarë janë C.nr. dhe P.nr.?",
        text: "**C.nr.** është numri i lëndës në gjykatë. **P.nr.** është numri te përmbaruesi. Asnjëri nuk është i detyrueshëm; **P.nr.** mund të shtohet më vonë.",
      },
      {
        q: "Si të shtoj një procedim?",
        roles: WRITERS,
        steps: [
          "Klikoni **Procedim i Ri**.",
          "Zgjidhni klientin.",
          "Plotësoni **Gjykata/Përmbaruesi**, **Data e Inicimit** dhe **Data e Seancës**.",
          "Klikoni **Krijo Procedimin**.",
        ],
        text: "Te **Ngarko Dokument** mund të bashkëngjitni PDF ose Word. Nëse klienti ka tashmë procedim, C.nr., gjykata dhe data e inicimit plotësohen vetë dhe nuk ndryshohen.",
        img: "legal-new",
        show: ["Procedim i Ri"],
      },
      {
        q: "Si të shënoj seancën, vendimin ose statusin?",
        roles: WRITERS,
        steps: [
          "Te procedimi klikoni ikonën e lapsit (në kompjuter shfaqet kur kaloni mausin mbi rresht).",
          "Ndryshoni **Statusi**, datën e seancës tjetër ose të vendimit, shumën, **C.nr.**, **P.nr.** ose shënimet.",
          "Klikoni **Ruaj Ndryshimet**.",
        ],
        img: "legal-edit",
      },
      {
        q: "Si të gjej një lëndë?",
        text: "Kërkoni me emër, numër kredie, gjykatë ose numër lënde. Klikoni rreshtin për ta hapur klientin.",
      },
    ],
  },

  "/institutions": {
    title: "Institucionet",
    intro: "Bankat dhe institucionet: borxhi, pagesat, premtimet dhe aktivitetet për secilin.",
    topics: [
      {
        q: "Si ta lexoj tabelën?",
        list: [
          "**Portofoli**: borxhi që ka mbetur dhe numri i klientëve.",
          "**Pagesat**, **Premtimet**, **Aktivitetet**: vetëm për periudhën e zgjedhur te **Periudha**.",
          "**Shkalla**: sa është arkëtuar në periudhë krahasuar me borxhin fillestar.",
        ],
        phone: {
          list: [
            "Çdo bankë ka kartën e vet: borxhi aktual dhe origjinal, klientët dhe shkalla e arkëtimit.",
            "Poshtë kartës: arkëtimet, premtimet dhe aktivitetet e periudhës së zgjedhur.",
          ],
        },
      },
      {
        q: "Si të shtoj ose ndryshoj një institucion?",
        roles: ADMIN,
        steps: [
          "Klikoni **Shto Institucion**, shkruani emrin dhe kodin e shkurtër, pastaj **Krijo**.",
          "Për ndryshim klikoni lapsin, për fshirje shportën (në kompjuter shfaqen kur kaloni mausin mbi rresht).",
        ],
        text: "Një institucion që ka kredi nuk mund të fshihet.",
        img: "banks",
        show: ["Shto Institucion"],
      },
    ],
  },

  "/reports": {
    title: "Raporte",
    intro: "Shkarkoni të dhëna në Excel.",
    topics: [
      {
        q: "Si të shkarkoj një raport?",
        steps: [
          "Klikoni raportin që ju duhet.",
          "Nëse doni, zgjidhni periudhën (**Nga** dhe **Deri**). Pa periudhë merren të gjitha.",
          "Klikoni **Ekzekuto Raportin**. Skedari shkarkohet te **Downloads**.",
        ],
        img: ["reports-pick", "reports-run"],
      },
      {
        q: "Cilin raport të zgjedh?",
        list: [
          "**Klientët e Mi** (ose **Lista e Klientëve**): klientët me borxhin dhe statusin.",
          "**Raporti me Pagesa të Realizuara**: pagesat.",
          "**Statusi i Marrëveshjeve**: marrëveshjet dhe këstet.",
          "**Këste me Vonesë**: këstet e papaguara me afat të kaluar.",
          "**Klientët Gjyqësore**: procedimet juridike.",
          "**Raporti me Aktivitete**: telefonatat, vizitat dhe shënimet.",
          "**Klientët në Vonesë**: klientët me premtim të kaluar (periudha nuk vlen këtu).",
          "**Raporti i Premtimeve**: të gjitha premtimet dhe a janë mbajtur.",
        ],
      },
      {
        q: "Çfarë përfshin raporti?",
        roles: OFFICER,
        text: "Vetëm klientët dhe veprimet tuaja.",
      },
      {
        q: "Çfarë përfshin raporti?",
        roles: MANAGER,
        text: "Ju zgjidhni te **Të dhënat për**: **Gjithë zyra** (zgjedhur që në fillim), **Vetëm të miat**, ose një zyrtar i zyrës suaj. Te pagesat dhe aktivitetet, për një person dalin ato që i ka regjistruar ai.",
      },
      {
        q: "Raporti doli bosh. Pse?",
        text: "Zakonisht periudha nuk ka të dhëna. Zgjidhni një periudhë më të gjatë ose lëreni bosh.",
      },
    ],
  },

  "/analytics": {
    title: "Analitikë",
    intro: "Grafikë për arkëtimet, klientët me afat të kaluar dhe mënyrën si paguajnë klientët.",
    topics: [
      {
        q: "Çfarë janë klientët me datë të kaluar?",
        list: [
          "**Ndjekja e radhës**: data e ndjekjes ka kaluar.",
          "**Premtimet**: data e premtimit ka kaluar pa pagesë.",
          "**Vonesat**: 1 deri në 30 ditë pas afatit.",
          "**Dështimet**: më shumë se 30 ditë pas afatit.",
        ],
        text: "Klikoni një kartë, shtyllë ose numër për ta hapur listën e atyre klientëve.",
        img: "analytics",
      },
      {
        q: "Cili zyrtar ka klientë me datë të kaluar?",
        roles: ["ADMIN", "MANAGER", "VIEWER"],
        text: "Te **Monitorimi i filtrave**, pamja **Sipas zyrtarit** ka një rresht për çdo zyrtar: **Ndjekja**, **Vonesat** dhe **Dështimet**. Klikoni numrin për t'i parë ata klientë. **Gjithsej** tregon të njëjtat numra pa ndarje.",
      },
      {
        q: "Si të shoh grafikët e një zyrtari?",
        roles: LEADS,
        text: "Zgjidhni emrin te filtri **Oficeri**. Të gjithë grafikët tregojnë vetëm atë zyrtar. Pastrojeni filtrin për të parë përsëri të gjithë.",
      },
      {
        q: "Çfarë tregojnë grafikët tjerë?",
        roles: ["ADMIN", "MANAGER", "VIEWER"],
        list: [
          "**Arkëtimet**: paratë e mbledhura gjatë periudhës.",
          "**Numri i pagesave**: sa pagesa janë bërë gjatë periudhës.",
          "**Rezultatet e aktiviteteve**: si përfundojnë telefonatat dhe vizitat.",
          "**Borxhi sipas Institucionit**: sa borxh ka mbetur për secilën bankë.",
        ],
      },
      {
        q: "Çfarë tregon historia e pagesave?",
        text: "Klientët ndahen sipas kohës kur kanë paguar për herë të fundit para këtij muaji. **Jeshile**: sa prej tyre kanë paguar sërish këtë muaj. **Vjollcë**: sa ende s'kanë paguar. **6 nga 21** do të thotë: nga 21 klientë, 6 kanë paguar.",
      },
      {
        q: "Të dhënat e kujt shoh?",
        roles: OFFICER,
        text: "Vetëm të klientëve tuaj.",
      },
      {
        q: "Si të shoh vetëm një zyrë?",
        roles: ADMIN,
        text: "Zgjidhni zyrën te filtri **Zyra**. Pa zgjedhje shihni gjithë DLR.",
      },
      {
        q: "Ku ndihet filtri Periudha?",
        text: "Në fillim shihni **Ky muaj**. Te **Periudha** zgjidhni një periudhë tjetër. Klientët me datë të kaluar, borxhi dhe historia e pagesave tregojnë gjendjen e sotme. Çdo grafik ka butonin **i** që shpjegon se çfarë llogarit.",
      },
    ],
  },

  "/performance": {
    title: "Performanca",
    intro: "Sa është arkëtuar, sa aktivitete janë bërë dhe sa premtime janë mbajtur.",
    topics: [
      {
        q: "Çfarë shoh këtu?",
        roles: OFFICER,
        list: [
          "Lart: arkëtimet tuaja, aktivitetet, premtimet e mbajtura dhe renditja juaj.",
          "**Arkëtimet**: javë pas jave, në euro ose numër pagesash, për ju ose gjithë DLR.",
          "Dy grafikë me të gjithë zyrtarët. Rreshti **Ju** është i juaji.",
        ],
        img: "performance",
      },
      {
        q: "Çfarë shoh këtu?",
        roles: ["ADMIN", "MANAGER", "VIEWER"],
        list: [
          "Lart: arkëtimet, pagesat, aktivitetet dhe premtimet e mbajtura.",
          "**Arkëtimet** javë pas jave, renditja e zyrtarëve, aktivitetet sipas llojit dhe tabela e plotë.",
        ],
        img: "performance",
      },
      {
        q: "Si të krahasoj zyrtarët?",
        roles: ["ADMIN", "MANAGER", "VIEWER"],
        text: "**Klasifikimi i Oficerëve** i rendit sipas shumës së arkëtuar. **Shiko të gjithë** hap listën e plotë.",
      },
      {
        q: "Si funksionon Periudha?",
        text: "Në fillim shihni **Ky muaj**; ndryshimi vlen për gjithë faqen. Për historinë e gjatë zgjidhni **12 muajt e fundit**. Shigjeta në karta krahason me periudhën e mëparshme.",
        show: ["has:Ky muaj"],
      },
      {
        q: "Kujt i llogaritet një arkëtim?",
        text: "Zyrtarit kryesor të klientit, pavarësisht kush e ka regjistruar pagesën.",
      },
      {
        q: "Si llogariten premtimet e mbajtura?",
        text: "Premtimet e mbajtura pjesëtohen me premtimet që u ka ardhur afati. Një premtim i zëvendësuar me një të ri nuk llogaritet as mirë as keq.",
      },
    ],
  },

  "/monitoring": {
    title: "Monitorimi",
    intro: "Puna dhe portofoli i çdo zyrtari.",
    topics: [
      {
        q: "Si ta përdor?",
        steps: [
          "Kërkoni zyrtarin, ose renditni listën sipas portofolit, klientëve ose aktiviteteve.",
          "Klikoni kartën e tij për t'i parë klientët.",
        ],
        img: "monitoring",
      },
      {
        q: "Cilët zyrtarë shoh?",
        roles: MANAGER,
        text: "Vetëm zyrtarët e zyrës suaj.",
      },
      {
        q: "Si të shoh kush çfarë ka bërë në sistem?",
        roles: ADMIN,
        text: "Hapni skedën **Regjistri i Auditimit**. Mund të filtroni sipas përdoruesit, veprimit dhe datës.",
        show: ["Regjistri i Auditimit"],
      },
    ],
  },

  "/monitoring/[id]": {
    title: "Faqja e zyrtarit",
    intro: "Klientët e këtij zyrtari, me të njëjtat skeda si te faqja Klientët.",
    topics: [
      {
        q: "Çfarë tregojnë kartat lart?",
        text: "Klientët aktivë, portofolin, premtimet e hapura, vonesat, dështimet, premtimet e mbajtura dhe aktivitetet e muajit. Klikoni një kartë për ta hapur listën.",
      },
      {
        q: "Ku i shoh aktivitetet e tij?",
        text: "Te skeda **Aktivitetet**. Janë aktivitetet që ky zyrtar i ka regjistruar vetë.",
        show: ["Aktivitetet"],
      },
    ],
  },

  "/hr": {
    title: "Udhëzime",
    intro: "Manualet dhe rregulloret e brendshme të kompanisë.",
    topics: [
      {
        q: "Si ta hap një dokument?",
        text: "Klikoni **Hap** te dokumenti.",
        phone: { text: "Prekni ikonën e syrit te dokumenti." },
      },
      {
        q: "Si të shtoj një dokument?",
        roles: LEADS,
        steps: [
          "Klikoni **Shto Dokument**.",
          "Zgjidhni skedarin (PDF, Word, Excel ose PowerPoint) dhe shkruani titullin.",
          "Klikoni **Ngarko**.",
        ],
        img: "guides",
        show: ["Shto Dokument"],
      },
      { q: "Si të fshij një dokument?", roles: ADMIN, text: "Klikoni ikonën e shportës dhe konfirmoni me **Fshi**." },
    ],
  },

  "/leave": {
    title: "Pushimet",
    intro: "Sa ditë pushim keni dhe kërkesat tuaja.",
    topics: [
      {
        q: "Si të kërkoj pushim?",
        steps: [
          "Klikoni **Kërko Pushim**.",
          "Zgjidhni llojin: **Pushim Vjetor**, **Pushim i Sëmurë** ose **Pushim pa Pagë**.",
          "Zgjidhni **Ditë të plota** ose **Gjysmë dite**, pastaj datat. Fillimi dhe mbarimi duhet të jenë ditë pune.",
          "Klikoni **Dërgo Kërkesën**. Administratori e aprovon ose e refuzon.",
        ],
        img: ["leave-button", "leave-form"],
        show: ["Kërko Pushim"],
      },
      {
        q: "Si llogariten ditët?",
        list: [
          "Çdo muaj shtohen 1.5 ditë.",
          "Në qershor, ditët mbi 9 humbin. Planifikojini me kohë.",
          "Vikendet dhe festat nuk llogariten.",
          "Vetëm pushimi vjetor zbritet nga bilanci.",
          "**Disponueshme** i ka hequr tashmë ditët në pritje dhe ato të aprovuara për muajt e ardhshëm.",
        ],
      },
      { q: "Si ta anuloj një kërkesë?", text: "Sa është **Në Pritje**, klikoni **Anulo**. Për pushim të aprovuar, kontaktoni administratorin." },
      { q: "Më thotë që bilanci nuk është konfiguruar.", text: "Administratori duhet ta vendosë bilancin tuaj. Njoftojeni." },
    ],
  },

  "/leave/admin": {
    title: "Menaxhimi i pushimeve",
    intro: "Aprovimi i kërkesave dhe ditët e pushimit të stafit.",
    topics: [
      {
        q: "Si të aprovoj ose refuzoj një kërkesë?",
        steps: [
          "Te skeda **Kërkesat** klikoni **Shqyrto**.",
          "Nëse doni, shkruani një shënim.",
          "Klikoni **Aprovo** ose **Refuzo**.",
        ],
        text: "Ikona **X** në listë e refuzon menjëherë, pa shënim.",
        phone: { text: "**Refuzo** në listë e refuzon pa shënim, pasi ta konfirmoni." },
        img: "leave-admin",
        show: ["Shqyrto"],
      },
      {
        q: "Si të anuloj një pushim të aprovuar?",
        text: "Te **Pushime të Aprovuara** klikoni **Anulo** dhe konfirmoni. Ditët e pushimit vjetor rikthehen.",
      },
      {
        q: "Si t'i vendos ditët e një punëtori?",
        steps: [
          "Te skeda **Stafi** klikoni **Menaxho**.",
          "**Bilanci Fillestar**: data nga e cila llogariten ditët dhe sa ditë kishte atëherë.",
          "**Rregullim Manual**: shtoni ose hiqni ditë dhe shkruani arsyen.",
          "Klikoni **Ruaj Ndryshimet**.",
        ],
        phone: {
          steps: [
            "Te skeda **Stafi** prekni ikonën ⚙ te punëtori.",
            "**Bilanci Fillestar**: data nga e cila llogariten ditët dhe sa ditë kishte atëherë.",
            "**Rregullim Manual**: shtoni ose hiqni ditë dhe shkruani arsyen.",
            "Prekni **Ruaj Ndryshimet**.",
          ],
        },
        img: "leave-balance",
        show: ["Stafi"],
      },
      { q: "Si të shkarkoj listën?", text: "Butoni **Excel**: te **Stafi** shkarkon bilancet, te **Kërkesat** pushimet e aprovuara.", show: ["Excel"] },
    ],
  },

  "/import": {
    roles: ADMIN,
    title: "Importi",
    intro: "Ngarkimi i shumë të dhënave njëherësh nga Excel ose CSV. Asgjë nuk ruhet pa e konfirmuar.",
    topics: [
      {
        q: "Si funksionon çdo import?",
        steps: [
          "Zgjidhni skedën: klientë, aktivitete, pagesa ose ndryshime të pjesshme.",
          "Shkarkoni shabllonin dhe plotësojeni. Mos i ndryshoni titujt e kolonave.",
          "Ngarkoni skedarin dhe klikoni **Kontrollo dokumentin**.",
          "Lexoni sa rreshta do të ruhen dhe cilët kanë gabime.",
          "Nëse është në rregull, klikoni butonin **Po, …** për ta ruajtur.",
        ],
        img: "import-steps",
      },
      {
        q: "Si duhen shkruar datat dhe shumat?",
        list: [
          "Datat: 25.12.2026 ose 2026-12-25 (gjithmonë dita para muajit).",
          "Shumat: 1234.50 ose 1.234,50.",
          "Deri në 20 MB dhe 50,000 rreshta për skedar.",
          "Zyrtari, institucioni dhe qyteti shënohen me kodet që gjenden në faqe.",
        ],
      },
      {
        q: "A krijohen dyfishime nëse e ngarkoj dy herë?",
        list: [
          "Klientët: kreditë ekzistuese kalohen dhe nuk ndryshohen.",
          "Aktivitetet: i njëjti klient, lloj, ditë dhe shënim refuzohet.",
          "Pagesat: i njëjti klient, shumë dhe datë refuzohet. Nëse është vërtet pagesë e dytë, regjistrojeni me dorë.",
        ],
      },
      {
        q: "Si të fshij shumë pagesa njëherësh?",
        steps: [
          "Hapni **Ndryshime të Pjesshme** dhe zgjidhni **Fshi Pagesa**.",
          "Në kolonën e parë shkruani referencat e pagesave.",
          "Klikoni **Kontrollo dokumentin**, pastaj konfirmoni.",
        ],
        text: "Borxhi i klientëve kthehet. Pagesat e importuara para 22 Dhjetorit 2026 nuk e kanë zbritur borxhin, prandaj fshirja e tyre nuk e ndryshon.",
        img: "import-delete",
      },
      {
        q: "Si të ndryshoj shumë të dhëna njëherësh?",
        text: "Te **Ndryshime të Pjesshme** zgjidhni çfarë ndryshoni (zyrtarin, zyrën, borxhin, garantorin, pagesat etj.), shkarkoni shabllonin e atij ndryshimi dhe ngarkojeni. Këto ndryshime nuk kanë **Anulo**.",
      },
      {
        q: "Si ta anuloj një import të gabuar?",
        steps: [
          "Hapni skedën **Historiku** dhe gjeni importin.",
          "Klikoni **Anulo**, lexoni çfarë do të fshihet dhe konfirmoni.",
        ],
        text: "Klientët dhe aktivitetet anulohen brenda 48 orëve. Pagesat mund të anulohen në çdo kohë. Klienti që ka tashmë veprime nuk fshihet.",
        show: ["has:Historiku"],
      },
    ],
  },

  "/admin/users": {
    title: "Përdoruesit",
    intro: "Llogaritë e stafit.",
    topics: [
      {
        q: "Si të shtoj një përdorues?",
        roles: ADMIN,
        steps: [
          "Klikoni **Përdorues i Ri**.",
          "Shkruani emrin e përdoruesit, emrin e plotë, rolin, zyrën dhe fjalëkalimin (së paku 8 shenja).",
          "Klikoni **Krijo Përdoruesin**.",
        ],
        img: "users-new",
        show: ["Përdorues i Ri"],
      },
      {
        q: "Çfarë bëjnë butonat te përdoruesi?",
        roles: ADMIN,
        steps: [
          "Çelësi: vendos një fjalëkalim të ri.",
          "Lapsi: ndryshon emrin, rolin ose zyrën.",
          "Personi me x: e çaktivizon llogarinë.",
        ],
        phone: { steps: undefined, text: "Prekni **⋮** te përdoruesi: ndrysho, rivendos fjalëkalimin ose çaktivizo." },
        img: "users-actions",
      },
      {
        q: "Çfarë mund të bëjë secili rol?",
        list: [
          "**Administrator**: gjithçka.",
          "**Menaxher**: punon me klientët e zyrës së vet.",
          "**Oficer**: punon me klientët e vet.",
          "**Vëzhgues**: vetëm shikon.",
        ],
      },
      {
        q: "Dikush nuk punon më. Çfarë bëj?",
        roles: ADMIN,
        text: "Zgjidhni **Çaktivizo**. Humb qasjen menjëherë. Te skeda **Joaktiv** mund ta riaktivizoni. Klientët e tij kalojini te dikush tjetër.",
      },
      {
        q: "Çfarë do të thotë MFA ✓ dhe MFA ✗?",
        text: "✓: përdoruesi e ka aktivizuar hyrjen me dy hapa. ✗: hyn vetëm me fjalëkalim.",
      },
    ],
  },

  "/admin/reference": {
    title: "Zyret",
    intro: "Krahasimi i zyrave: klientët, zyrtarët, borxhi, arkëtimet dhe aktivitetet.",
    topics: [
      { q: "Si të ndryshoj periudhën?", text: "Me **Periudha** ndryshojnë arkëtimet dhe aktivitetet. Numrat e tjerë tregojnë gjendjen e sotme.", show: ["has:Ky muaj"] },
      {
        q: "Si të shtoj një zyrë?",
        roles: ADMIN,
        steps: [
          "Klikoni **Shto Zyrë**.",
          "Shkruani emrin dhe kodin (2 deri në 10 shkronja të mëdha).",
          "Klikoni **Krijo Zyrën**.",
        ],
        img: "offices-new",
        show: ["Shto Zyrë"],
      },
    ],
  },

  "/admin/system": {
    title: "Cilësimet",
    intro: "Profili juaj, fjalëkalimi dhe siguria e llogarisë.",
    topics: [
      {
        q: "Si ta aktivizoj hyrjen me dy hapa (MFA)?",
        steps: [
          "Instaloni **Google Authenticator** në telefon.",
          "Këtu klikoni **Aktivizo** dhe skanoni kodin QR me aplikacion.",
          "Shkruani kodin 6-shifror dhe klikoni **Konfirmo dhe Aktivizo**.",
        ],
        text: "Pas kësaj, sa herë hyni do t'ju kërkohet kodi nga telefoni.",
        img: "mfa",
        show: ["Aktivizo"],
      },
      {
        q: "Si ta çaktivizoj MFA?",
        steps: [
          "Klikoni **Çaktivizo**.",
          "Shkruani kodin nga aplikacioni dhe klikoni **Konfirmo Çaktivizimin**.",
        ],
        show: ["Çaktivizo"],
      },
      { q: "Si ta ndryshoj emrin ose rolin?", text: "Nuk ndryshohen këtu. Kontaktoni administratorin." },
    ],
  },
};

/** The page whose help belongs to `pathname`. */
function keyFor(pathname: string): string | null {
  return HELP[pathname] ? pathname
    : /^\/cases\/[^/]+$/.test(pathname) ? "/cases/[id]"
    : /^\/monitoring\/[^/]+$/.test(pathname) ? "/monitoring/[id]"
    : null;
}

export function forRole(topics: HelpTopic[], role?: string): HelpTopic[] {
  return topics.filter((t) => !t.roles || t.roles.includes((role ?? "VIEWER") as Role));
}

/** The help for the page at `pathname`, with only the questions meant for this role. */
export function helpFor(pathname: string, role?: string): HelpPage | null {
  const key = keyFor(pathname);
  const page = key ? HELP[key] : null;
  if (!page || (page.roles && !page.roles.includes(role as Role))) return null;
  return { ...page, topics: forRole(page.topics, role) };
}

/** Upper/lower case and ë/ç do not matter when searching. */
const fold = (s: string) => s.toLowerCase().replace(/ë/g, "e").replace(/ç/g, "c").replace(/\*\*/g, "");

const textOf = (b?: HelpBody) => b ? [b.text, ...(b.steps ?? []), ...(b.list ?? [])].join(" ") : "";

/** Questions from every page this role can use that contain every word of `query`, best first. */
export function searchHelp(query: string, role: string | undefined, allowed: (path: string) => boolean) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const sources = [
    ...Object.entries(HELP)
      .filter(([path, page]) => allowed(path) && (!page.roles || page.roles.includes(role as Role)))
      .map(([, page]) => ({ where: page.title, topics: forRole(page.topics, role) })),
    { where: "Për gjithë faqen", topics: forRole(GENERAL_TOPICS, role) },
  ];
  return sources
    .flatMap(({ where, topics }) => topics.map((topic) => {
      const q = fold(topic.q), all = q + " " + fold(textOf(topic) + " " + textOf(topic.phone) + " " + where);
      // A match in the question counts for more than one inside the answer
      const score = words.every((w) => all.includes(w)) ? 1 + words.filter((w) => q.includes(w)).length : 0;
      return { where, topic, score };
    }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);
}
