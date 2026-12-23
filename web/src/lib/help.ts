/**
 * Help texts shown by the "?" button (components/layout/Help.tsx).
 *
 * Rules when editing:
 *  - Say only what the website really does. When a screen or a rule changes, change the text here too.
 *  - Button and field names are written exactly as on screen, between ** ** (shown in bold).
 *  - `roles` limits a question to those roles; without it everyone sees it.
 *  - `img` is a file in public/help/, taken with scripts/help-screenshots.mjs (made-up data only).
 */

export type Role = "ADMIN" | "MANAGER" | "OFFICER" | "VIEWER";

export interface HelpTopic {
  q: string;
  text?: string;
  steps?: string[];
  list?: string[];
  img?: string;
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

// ── Shown at the bottom of every page ────────────────────────────────────────

export const GENERAL_TOPICS: HelpTopic[] = [
  {
    q: "Si ta gjej një klient?",
    steps: [
      "Klikoni kutinë e kërkimit lart (në telefon: ikonën e kërkimit). Te faqja e klientit fillimisht klikoni **← Klientët**.",
      "Shkruani të paktën 2 shkronja: emrin, mbiemrin, numrin e kredisë së bankës ose numrin personal.",
      "Klikoni klientin, ose shtypni **Enter** për të hapur rezultatin e parë.",
    ],
    text: "Nuk ka rëndësi nëse shkruani ë/e ose ç/c. Kërkimi gjen çdo klient në DLR, edhe të zyrtarëve të tjerë. Te çdo rezultat shihet **Zyrtari** që e ka. Në kompjuter mund të shtypni **/** për të shkuar direkt te kërkimi.",
    img: "search",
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
  },
  {
    q: "Si ta ndryshoj fjalëkalimin?",
    steps: [
      "Në menunë majtas klikoni **Cilësimet**.",
      "Shkruani **Fjalëkalimi Aktual** dhe dy herë fjalëkalimin e ri (së paku 8 shenja, me një shkronjë të madhe dhe një numër).",
      "Klikoni **Përditëso Fjalëkalimin**.",
    ],
    text: "Nëse e keni harruar fjalëkalimin, administratori ju vendos një të ri.",
  },
  {
    q: "Pse më nxjerr jashtë sistemi?",
    text: "Për siguri, pas 30 minutash pa përdorim dilni vetë nga sistemi. 5 minuta para shfaqet një paralajmërim: klikoni **Vazhdoni** që të qëndroni.",
  },
  {
    q: "Si ta përdor në telefon?",
    text: "Menuja është poshtë: **Ballina**, **Klientët**, **Aktivitete**, **Pagesat** dhe **Më shumë** (aty janë faqet e tjera).",
  },
];

// ── One entry per page ───────────────────────────────────────────────────────

export const HELP: Record<string, HelpPage> = {
  "/dashboard": {
    title: "Ballina",
    intro: "Pamja e parë e ditës: numrat kryesorë dhe klientët që kërkojnë vëmendje. Klikoni një rresht për ta hapur klientin.",
    topics: [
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
        img: "dashboard-officer",
      },
      {
        q: "Nga t'ia filloj ditën?",
        roles: OFFICER,
        steps: [
          "Kontaktoni klientët te **Ndjekje Sot**.",
          "Pastaj ata te **Premtime me Vonesë**.",
          "Para se të skadojë, kujtojini premtimin atyre te **Premtime Afër Skadencës**.",
          "Pas çdo kontakti hapni klientin dhe klikoni **Regjistro Aktivitet**.",
        ],
      },
      {
        q: "Çfarë shoh në këtë faqe?",
        roles: LEADS,
        list: [
          "Lart: portofoli, shuma e arkëtuar këtë muaj, klientët aktivë dhe këstet me vonesë.",
          "Aktivitetet e fundit (tuajat ose të ekipit), **Premtime me Vonesë** dhe **Pagesat e Fundit**.",
          "**Raporte**: shkarkime të shpejta në Excel.",
        ],
        img: "dashboard-admin",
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
        img: "cases",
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
          "Klikoni **Excel**: shkarkohet lista që po shihni (në kompjuter).",
        ],
      },
      {
        q: "Si të regjistroj një klient të ri?",
        roles: LEADS,
        steps: [
          "Klikoni **Klient i Ri** (në telefon: **Regjistro**).",
          "Shkruani numrin personal ose të biznesit dhe klikoni **Kërko**. Nëse personi ekziston, të dhënat plotësohen vetë.",
          "Plotësoni numrin e kredisë, institucionin, emrin, shumën e financuar dhe borxhin aktual.",
          "Te **Detaje Shtesë** shtoni telefonin, adresën dhe zyrtarin.",
          "Klikoni **Regjistro Klientin**.",
        ],
      },
      {
        q: "Si të heq një klient nga lista?",
        roles: ADMIN,
        steps: [
          "Në rreshtin e klientit klikoni ikonën e shportës.",
          "Shkruani arsyen dhe klikoni **Hiq Klientin**.",
        ],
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
        text: "Lart djathtas: **Regjistro Aktivitet**, **Regjistro Pagesën** dhe butoni **⋯** për veprimet e tjera. Në telefon butonat kanë vetëm ikonë.",
        img: "case",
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
        img: "log-activity",
      },
      {
        q: "Çfarë ndodh me premtimin?",
        list: [
          "Vlen gjithmonë vetëm premtimi i fundit. Ai i vjetri mbetet në histori.",
          "Kur klienti paguan shumën e premtuar (me datë pas ditës kur u regjistrua premtimi), premtimi quhet i mbajtur dhe klienti del nga lista.",
          "Nëse paguan më pak, premtimi mbetet në listë derisa të plotësohet shuma.",
          "Nëse kalon data pa u paguar, klienti shkon te **Vonesat**, e pas 30 ditësh te **Dështimet**.",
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
        img: "add-payment",
      },
      {
        q: "Si të bëj marrëveshje me këste?",
        roles: WRITERS,
        steps: [
          "Klikoni **⋯** dhe pastaj **Krijo Marrëveshje**.",
          "Shkruani **Shuma Totale**, zgjidhni **Këste** (sa muaj) dhe **Data e Fillimit**.",
          "Klikoni **Krijo Marrëveshje**. Këstet llogariten vetë.",
        ],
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
      },
      {
        q: "Si të ndryshoj statusin e klientit?",
        roles: WRITERS,
        steps: [
          "Klikoni **⋯** dhe pastaj **Ndrysho Statusin / Fazën**.",
          "Zgjidhni statusin: Aktive, Pezulluar, Juridike, Mbyllur, Ankesë ose Aktgjykim.",
          "Shkruani arsyen te **Shënim** dhe klikoni **Përditëso**.",
        ],
      },
      {
        q: "Si të ndryshoj zyrtarin, zyrën ose borxhin?",
        roles: LEADS,
        steps: [
          "Klikoni **⋯** dhe pastaj **Ndrysho Detajet e Klientit**.",
          "Bëni ndryshimet dhe klikoni **Ruaj Ndryshimet**.",
        ],
        text: "Zyrtari i ri njoftohet vetë.",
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
      },
      {
        q: "Si të ngarkoj një dokument?",
        roles: WRITERS,
        steps: [
          "Hapni skedën **Dokumenta** dhe klikoni **Ngarko**.",
          "Zgjidhni skedarin dhe **Lloji i Dokumentit**, pastaj klikoni **Ngarko**.",
          "Për ta shkarkuar një dokument, klikoni emrin e tij.",
        ],
      },
      {
        q: "Si ta shoh ose shkarkoj historinë?",
        text: "Skeda **Pasqyrë** tregon kronologjinë. Skeda **Aktivitete** tregon aktivitetet dhe pagesat bashkë në tabelë; butoni **Excel** e shkarkon.",
      },
      {
        q: "Regjistrova pagesë gabimisht. Si ta rregulloj?",
        roles: LEADS,
        steps: [
          "Hapni skedën **Pagesa**.",
          "Klikoni ikonën e shportës te pagesa.",
          "Shkruani arsyen dhe klikoni **Fshi Pagesën**. Borxhi kthehet si më parë.",
        ],
        text: "Për të ndryshuar shumën ose datën, shkoni te faqja **Pagesat** dhe klikoni ikonën e lapsit.",
      },
      {
        q: "Regjistrova pagesë gabimisht. Si ta rregulloj?",
        roles: OFFICER,
        text: "Pagesën mund ta ndryshojë ose ta fshijë vetëm menaxheri ose administratori. Njoftojeni njërin prej tyre.",
      },
      {
        q: "Si të korrigjoj një aktivitet të gabuar?",
        roles: ADMIN,
        text: "Te **Pasqyrë** klikoni ikonën e lapsit për ta ndryshuar, ose shportën për ta fshirë (kërkohet arsyeja). Nëse fshihet një premtim, kthehet premtimi i mëparshëm.",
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
        img: "activities",
      },
      {
        q: "Si të regjistroj një aktivitet nga këtu?",
        roles: WRITERS,
        steps: [
          "Klikoni **Regjistro Aktivitet** (në telefon: **Regjistro**).",
          "Te **Klient** kërkoni me emër ose numër kredie dhe zgjidheni.",
          "Zgjidhni llojin dhe rezultatin, shkruani shënimin.",
          "Klikoni **Regjistro Aktivitetin**.",
        ],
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
    intro: "Regjistri i pagesave. Lart shihni arkëtimet e sotme, të muajit dhe numrin e transaksioneve.",
    topics: [
      {
        q: "Si të regjistroj një pagesë?",
        roles: WRITERS,
        steps: [
          "Klikoni **Regjistro Pagesë** (në telefon: **Regjistro**).",
          "Te **Klienti** kërkoni me emër ose numër kredie dhe zgjidheni.",
          "Shkruani **Shuma** dhe **Data e Pagesës**.",
          "Sipas nevojës plotësoni **Pagesa e Ardhshme** (krijohet premtim).",
          "Klikoni **Regjistro Pagesën**. Borxhi i klientit zbritet vetë.",
        ],
        img: "payments",
      },
      {
        q: "Cilat pagesa shoh?",
        roles: OFFICER,
        text: "Pagesat që i keni regjistruar ju. Te **Performanca**, arkëtimi i llogaritet zyrtarit kryesor të klientit, kushdo që e ka regjistruar.",
      },
      {
        q: "Si të gjej dhe të shkarkoj pagesat?",
        text: "Kërkoni me emër ose numër kredie, ose zgjidhni **Periudha**. Butoni **Excel** (në kompjuter) shkarkon listën.",
      },
      {
        q: "Si të ndryshoj ose të fshij një pagesë?",
        roles: LEADS,
        steps: [
          "Në rreshtin e pagesës klikoni lapsin për ta ndryshuar, pastaj **Ruaj Ndryshimet**.",
          "Ose klikoni shportën, shkruani arsyen dhe klikoni **Fshi Pagesën**.",
        ],
        text: "Borxhi i klientit përshtatet vetë.",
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
        img: "agreements",
      },
      {
        q: "Si të krijoj një marrëveshje?",
        roles: WRITERS,
        steps: [
          "Klikoni **Marrëveshje e Re** (në telefon: **Regjistro**).",
          "Zgjidhni klientin.",
          "Shkruani **Shuma Totale**, **Numri i Kësteve** dhe **Data e Këstit të Parë**.",
          "Klikoni **Krijo Marrëveshjen**.",
        ],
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
        img: "legal",
      },
      {
        q: "Si të shtoj një procedim?",
        roles: WRITERS,
        steps: [
          "Klikoni **Procedim i Ri** (në telefon: **Regjistro**).",
          "Zgjidhni klientin.",
          "Plotësoni **Gjykata/Përmbaruesi**, **Data e Inicimit** dhe **Data e Seancës**.",
          "Klikoni **Krijo Procedimin**.",
        ],
        text: "Nëse klienti ka tashmë procedim, C.nr., gjykata dhe data e inicimit plotësohen vetë dhe nuk ndryshohen.",
      },
      {
        q: "Si të shënoj seancën, vendimin ose statusin?",
        roles: WRITERS,
        steps: [
          "Në fund të rreshtit klikoni ikonën e lapsit.",
          "Ndryshoni **Statusi**, datën e seancës tjetër ose të vendimit, shumën, **C.nr.**, **P.nr.** ose shënimet.",
          "Klikoni **Ruaj Ndryshimet**.",
        ],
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
        ],
      },
      {
        q: "Si të shtoj ose ndryshoj një institucion?",
        roles: ADMIN,
        steps: [
          "Klikoni **Shto Institucion**, shkruani emrin dhe kodin e shkurtër, pastaj **Krijo**.",
          "Për ndryshim klikoni lapsin; për fshirje shportën.",
        ],
        text: "Një institucion që ka kredi nuk mund të fshihet.",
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
        img: "reports",
      },
      {
        q: "Cilin raport të zgjedh?",
        list: [
          "**Klientët e Mi**: lista e klientëve me borxhin dhe statusin.",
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
        text: "**Klientët e Mi**, pagesat dhe aktivitetet: vetëm tuajat personale. Marrëveshjet, këstet, juridiku, premtimet dhe klientët në vonesë: gjithë zyra juaj.",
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
        text: "Klikoni një kartë ose shtyllë për ta hapur listën e atyre klientëve.",
        img: "analytics",
      },
      {
        q: "Çfarë tregon historia e pagesave?",
        text: "Klientët ndahen sipas kohës kur kanë paguar për herë të fundit para këtij muaji. Ngjyra e gjelbër tregon sa prej tyre kanë paguar sërish këtë muaj.",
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
        text: "Numrat dhe grafikët e periudhës ndryshojnë me **Periudha**. Çdo grafik ka butonin **i** që shpjegon se çfarë llogarit.",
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
          "**12 muajt e fundit**: historia juaj, në euro ose numër pagesash, për ju ose gjithë DLR.",
          "Dy grafikë me të gjithë zyrtarët. Rreshti **Ju** është i juaji.",
        ],
        img: "performance",
      },
      {
        q: "Çfarë shoh këtu?",
        roles: ["ADMIN", "MANAGER", "VIEWER"],
        list: [
          "Lart: arkëtimet, pagesat, aktivitetet dhe premtimet e mbajtura.",
          "**12 muajt e fundit**, renditja e zyrtarëve, aktivitetet sipas llojit dhe tabela e plotë.",
        ],
      },
      {
        q: "Si funksionon Periudha?",
        text: "Ndryshon gjithçka në faqe, përveç grafikut **12 muajt e fundit**. Shigjeta në karta krahason me periudhën e mëparshme.",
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
      },
    ],
  },

  "/hr": {
    title: "Udhëzime",
    intro: "Manualet dhe rregulloret e brendshme të kompanisë.",
    topics: [
      { q: "Si ta hap një dokument?", text: "Klikoni **Hap** te dokumenti." },
      {
        q: "Si të shtoj një dokument?",
        roles: LEADS,
        steps: [
          "Klikoni **Shto Dokument**.",
          "Zgjidhni skedarin (PDF, Word, Excel ose PowerPoint) dhe shkruani titullin.",
          "Klikoni **Ngarko**.",
        ],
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
        img: "leave",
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
        img: "leave-admin",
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
      },
      { q: "Si të shkarkoj listën?", text: "Butoni **Excel**: te **Stafi** shkarkon bilancet, te **Kërkesat** pushimet e aprovuara." },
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
        img: "import",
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
          "Klikoni **Përdorues i Ri** (në telefon: **Shto**).",
          "Shkruani emrin e përdoruesit, emrin e plotë, rolin, zyrën dhe fjalëkalimin (së paku 8 shenja).",
          "Klikoni **Krijo Përdoruesin**.",
        ],
        img: "users",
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
        q: "Si të rivendos një fjalëkalim?",
        roles: ADMIN,
        steps: [
          "Te përdoruesi klikoni ikonën e çelësit.",
          "Shkruani dy herë fjalëkalimin e ri dhe klikoni **Rivendos Fjalëkalimin**.",
        ],
      },
      {
        q: "Dikush nuk punon më. Çfarë bëj?",
        roles: ADMIN,
        text: "Klikoni **Çaktivizo** (ikona e personit me x). Humb qasjen menjëherë. Te skeda **Joaktiv** mund ta riaktivizoni. Klientët e tij kalojini te dikush tjetër.",
      },
    ],
  },

  "/admin/reference": {
    title: "Zyret",
    intro: "Krahasimi i zyrave: klientët, zyrtarët, borxhi, arkëtimet dhe aktivitetet.",
    topics: [
      { q: "Si të ndryshoj periudhën?", text: "Me **Periudha** ndryshojnë arkëtimet dhe aktivitetet. Numrat e tjerë tregojnë gjendjen e sotme." },
      {
        q: "Si të shtoj një zyrë?",
        roles: ADMIN,
        steps: [
          "Klikoni **Shto Zyrë**.",
          "Shkruani emrin dhe kodin (2 deri në 10 shkronja të mëdha).",
          "Klikoni **Krijo Zyrën**.",
        ],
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
      },
      { q: "Si ta ndryshoj emrin ose rolin?", text: "Nuk ndryshohen këtu. Kontaktoni administratorin." },
    ],
  },
};

/** The help for the page at `pathname`, with only the questions meant for this role. */
export function helpFor(pathname: string, role?: string): HelpPage | null {
  const key = HELP[pathname] ? pathname
    : /^\/cases\/[^/]+$/.test(pathname) ? "/cases/[id]"
    : /^\/monitoring\/[^/]+$/.test(pathname) ? "/monitoring/[id]"
    : null;
  const page = key ? HELP[key] : null;
  if (!page || (page.roles && !page.roles.includes(role as Role))) return null;
  return { ...page, topics: forRole(page.topics, role) };
}

export function forRole(topics: HelpTopic[], role?: string): HelpTopic[] {
  return topics.filter((t) => !t.roles || t.roles.includes((role ?? "VIEWER") as Role));
}
