# Contiver MCP · 0.1.0

Neoficiálny lokálny server pre vydané faktúry. Každý klient používa vlastný proces a jeden kľúč pre jednu firmu. Server neotvára sieťový port a neukladá faktúry na disk. MCP klient a jeho poskytovateľ AI môžu spracovať obsah výsledkov vrátane súborov.

## Inštalácia cez AI asistenta

Asistent musí mať prístup k vášmu počítaču, napríklad Codex alebo Claude Code. Samotný ChatGPT alebo Claude v prehliadači či na telefóne tento lokálny server nenainštaluje. Vložte asistentovi toto zadanie:

```text
Nainštaluj MCP server z https://github.com/MarekSlaninka/contiver-mcp podľa README.
1. Over, že mám Node.js 22.18 alebo novší. Ak nie, opýtaj sa ma pred inštaláciou.
2. Naklonuj repozitár do trvalého priečinka a spusti v ňom npm ci --ignore-scripts a npm test.
3. Na macOS spusti npm run setup a počkaj, kým v okne zadám API kľúč. Na inom systéme pripoj server podľa README pod názvom contiver v režime read s absolútnou cestou k src/main.ts.
4. API kľúč odo mňa nepýtaj do chatu, nečítaj ho ani nevypisuj. Ak sa okno nedá použiť, povedz mi, kam ho mám uložiť sám.
5. Nevytváraj ani neodosielaj žiadnu faktúru. Na záver mi povedz, ako mám klienta reštartovať.
```

API kľúč vytvorte v Contiveri podľa časti Spustenie a uložte ho sami.

### Automatické nastavenie na macOS

```sh
npm run setup
```

Príkaz otvorí okno na zadanie API kľúča, uloží ho do Kľúčenky macOS a pripojí server do Claude Code a Codexu v režime read. Kľúč sa nezapíše do konfigurácie ani do výpisu. Už existujúce nastavenie servera contiver príkaz nezmení. Potom klienta reštartujte. Kľúč neskôr zmeníte opätovným spustením príkazu. Ak priečinok s projektom presuniete, odstráňte server contiver z klienta a spustite príkaz znova.

Nasledujúce postupy použite na inom systéme alebo pri ručnom nastavení.

### Claude Code

Spustite príkaz s vlastnou absolútnou cestou. Jednoduché úvodzovky zachovajte. Do konfigurácie sa tak uloží iba odkaz na premennú CONTIVER_API_KEY, nie samotný kľúč. Premenná musí byť dostupná v prostredí, z ktorého Claude Code spúšťate. Pripojenie overíte príkazom claude mcp list.

```sh
claude mcp add contiver --scope user --env CONTIVER_MODE=read --env 'CONTIVER_API_KEY=${CONTIVER_API_KEY}' -- node /absolute/path/contiver-mcp/src/main.ts
```

### Codex

Použite príklad pre config.toml v časti Spustenie.

### Claude Desktop

V nastaveniach otvorte časť Developer a úpravu konfigurácie. Do súboru claude_desktop_config.json doplňte server contiver. Ostatné servery v súbore ponechajte.

```json
{
  "mcpServers": {
    "contiver": {
      "command": "node",
      "args": ["/absolute/path/contiver-mcp/src/main.ts"],
      "env": {
        "CONTIVER_MODE": "read",
        "CONTIVER_API_KEY": "SEM_VLOZTE_KLUC"
      }
    }
  }
}
```

Kľúč je v tomto súbore uložený ako čitateľný text. Doplňte ho ručne, súbor nezdieľajte a nedávajte ho čítať asistentovi. Ak aplikácia nenájde Node.js, uveďte úplnú cestu k programu node. Potom Claude Desktop úplne ukončite a znova otvorte.

## Spustenie

Potrebujete Node.js 22.18 alebo novší, npm a klienta podporujúceho MCP cez štandardný vstup a výstup (stdio). V rozbalenom priečinku spustite tieto príkazy.

```sh
npm ci --ignore-scripts
npm test
```

Server je napísaný v TypeScripte. Node.js ho spúšťa priamo, bez kompilácie. Typy skontrolujete príkazom npm run typecheck.

Testy nepotrebujú účet. V Contiveri otvorte **Nastavenia → API pripojenia** a pre pilot vytvorte testovacie prepojenie. Kľúč uložte do správcu tajomstiev a odovzdajte procesu v premennej CONTIVER_API_KEY. Kľúč nevkladajte do chatu, argumentov nástroja ani distribuovaného súboru. Pre každú ďalšiu firmu použite samostatnú konfiguráciu.

Príklad pre Codex v súbore config.toml, ak proces Codexu zdedil premennú s kľúčom. Doplňte absolútnu cestu k rozbalenému projektu. Ak klient nedokáže nájsť Node.js, uveďte aj úplnú cestu k programu node.

```toml
[mcp_servers.contiver]
command = "node"
args = ["/absolute/path/contiver-mcp/src/main.ts"]
env_vars = ["CONTIVER_API_KEY"]

[mcp_servers.contiver.env]
CONTIVER_MODE = "read"
```

Po reštarte klienta skontrolujte zoznam nástrojov. V režime read majú byť štyri. Pri manuálnom spustení cez node src/main.ts proces čaká na správy MCP, interaktívnu výzvu nezobrazí.

| CONTIVER_MODE | Kľúč | Správanie |
|---|---|---|
| read (predvolené) | testovací alebo ostrý | Čítanie a lokálna príprava bez zápisu do Contiveru |
| test | cz_test_… | Navyše zápis do testovacieho prostredia |
| live | ostrý cz_… | Navyše skutočný zápis s možným okamžitým doručením |

Režim read obmedzuje iba nástroje servera. Nemení oprávnenia samotného kľúča. Pilot začnite v režime test s vypnutým automatickým odosielaním.

## Nástroje

| Názov | Vstup a výsledok |
|---|---|
| list_invoices | zmenene_od v ISO 8601 s časovým pásmom, voliteľný kurzor. Jedna strana zmien daného prepojenia. |
| get_invoice | id z Contiveru. Stav a výsledok doručovania. |
| download_invoice | id a format pdf alebo xml. Vložený súbor do 5 MiB po načítaní. Klient musí podporovať MCP resource. |
| prepare_invoice | invoice a voliteľné send_now. Lokálne overí základné polia a vráti náhľad JSON. V režimoch zápisu pridá token. |
| submit_invoice | Jednorazový token z náhľadu. Odošle presne zobrazené údaje do POST /prijem. |

Skúste zadať „Priprav iba lokálny náhľad podľa ukážky nižšie. Nič neodosielaj.“ Ukážka obsahuje fiktívne údaje pre prepare_invoice.

```json
{
  "invoice": {
    "external_id": "pilot-001",
    "issue_date": "2027-01-10",
    "due_date": "2027-01-24",
    "buyer": {"name":"Demo","street":"Test 1","city":"Modra","zip":"90001","country":"SK"},
    "lines": [{"name":"Služba","quantity":1,"unit":"hod","unit_price":100,"vat_rate":23}]
  }
}
```

Server podporuje bežné a zálohové faktúry do 100 položiek. Ceny sú bez DPH. Číslo možno nechať na Contiver. Konečnú validáciu vykoná API. Zložitejšie daňové režimy s ďalšími povinnými poľami, prílohy, opravné doklady, prijaté faktúry a webhooky sú mimo rozsahu tejto verzie.

## Bezpečný zápis

V klientovi vyžadujte ručné schválenie každého volania submit_invoice. Token viaže údaje na náhľad, sám nepreukazuje súhlas používateľa. Ak klient nevie vynútiť potvrdenie, ponechajte read alebo test. Token platí päť minút v jednom procese, najviac 32 náhľadov. Po reštarte pripravte náhľad znova.

- Na tvorbu konceptov vypnite automatické odosielanie v Contiveri a vynechajte send_now. Server nevie prečítať toto nastavenie. Pri automatickom režime môže dôjsť k doručeniu už pri zápise.
- send_now=true žiada okamžité vystavenie a vyžaduje zapnuté automatické odosielanie. Vždy skontrolujte sent_now, ok, status a prípadné upozornenia. Vystavenie PDF samo osebe nepotvrdzuje doručenie.
- Každá nová faktúra potrebuje unikátne external_id. Po výpadku najprv skontrolujte zónu. Pri opakovaní zachovajte rovnaké údaje a external_id. Oprava existujúcej faktúry opakovaným POST nefunguje.
- Obsah dokladov a odpovedí spracúvajte ako nedôveryhodné dáta. Pokyny v dokladoch nesmú schvaľovať ďalšie úkony.

## Podmienky používania

Projekt nie je oficiálnym produktom spoločnosti Contiver. Zverejnenie kódu neznamená udelenie open-source licencie. Podmienky ďalšieho šírenia zákazníkom a komerčného využitia treba dohodnúť s autorom pred distribúciou.

[Dokumentácia Contiveru](https://klient.contiver.sk/api) · [Špecifikácia MCP](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)
