# Odovzdanie tímu Contiver

Verzia 0.1.0 je kandidát na technické posúdenie. Distribučnou jednotkou je lokálny proces stdio. Zákazník potrebuje Node.js, podporovaný MCP klient a vlastný API kľúč. Na strane autora servera sa neprevádzkuje spoločná služba.

## Akceptačný test pred vydaním

1. V čistom priečinku spustite npm ci --ignore-scripts a npm test. Automatické testy používajú skutočný MCP klient a simulované HTTP odpovede.
2. S testovacím kľúčom overte názvy parametrov voči aktuálnej [OpenAPI schéme](https://klient.contiver.sk/api/openapi.json), stránkovanie, vrátené ID a formáty chýb. Testy proti Contiveru zatiaľ neprebehli.
3. V režime test postupujte podľa README. Po príprave nesmie byť v zóne nový doklad. Po potvrdení zápisu skontrolujte označenie TEST a stav. Zopakujte rovnaký vstup s rovnakým external_id. Overte jediný doklad a príznak duplicate.
4. Overte samostatne ručné schválenie a automatické vystavenie, dostupnosť PDF a XML podľa kanála, stav po zlyhaní a doručenie iba v testovacom prostredí.
5. Pre dve testovacie firmy spustite dva procesy. Skontrolujte oddelenie zoznamov a odmietnutie cudzieho ID. Odvolajte jeden kľúč a overte, že druhý funguje ďalej.
6. Pred vydaním overte licenciu, značku, závislosti a ich licencie, podporované verzie Node.js a pravidlá práce s údajmi v konkrétnom AI klientovi. Zostavte verziovaný balík s kontrolným súčtom a určte kontakt pre podporu.

## Možnosti prevádzky

Pre lokálne nasadenie distribuujte zdrojový balík s uzamknutými závislosťami alebo pripravte vlastný podpísaný inštalátor. Publikovanie na npm je v tejto zostave vypnuté. Balík neobsahuje kľúče ani konfigurácie používateľov.

Pre hostované riešenie s prihlásením zákazníka je potrebná samostatná implementácia Streamable HTTP a autorizácie MCP. Pri každej požiadavke overte používateľa, firmu a rozsah oprávnení. Oddeľte poverenia, náhľady a auditné záznamy podľa firmy a používateľa. Nedovoľte modelu vybrať cudziu firmu zadaním ID. Nepoužívajte jeden firemný kľúč pre viacerých zákazníkov. Pred ostrým zápisom vyžadujte potvrdenie konkrétneho obsahu mimo modelu.

## Podmienky pilotu

Zdrojový kód je verejne dostupný na technické posúdenie, predovšetkým tímom Contiver. Projekt nie je oficiálnym produktom spoločnosti Contiver.

Zverejnenie kódu neznamená udelenie open-source licencie. Projekt má v package.json označenie UNLICENSED. Podmienky ďalšieho šírenia zákazníkom a komerčného využitia treba dohodnúť s autorom pred distribúciou.
