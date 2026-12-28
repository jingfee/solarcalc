# Solarcalc

A private, single-user app for tracking how much of the owner's home solar and battery setup has paid for itself. Code uses the English terms below; the UI uses the Swedish term given for each.

## Language

### Energy

**Bought** (sv: _Köpt_):
Electricity in kWh drawn from the grid during a month, as stated on the grid invoice.
_Avoid_: Consumption, import

**Produced** (sv: _Producerat_):
Electricity in kWh the solar panels generated during a month, as reported by iSolarCloud.
_Avoid_: Generated, yield

**Sold** (sv: _Inmatat_):
Electricity in kWh fed into the grid during a month, as stated on the grid invoice.
_Avoid_: Export, surplus

**Self-used** (sv: _Förbrukning egenproduktion_, short _Egenförbrukat_):
Produced minus sold. Energy lost in the battery counts as self-used, a known simplification.
_Avoid_: Self-consumption, own consumption

### Prices

**Grid** (sv: _Eldistribution_, short _Eldist_):
The delivery of electricity, invoiced by Vattenfall.
_Avoid_: Network, distribution, transmission

**Supply** (sv: _Elhandel_):
The electricity itself, invoiced by the electricity retailer separately from the grid.
_Avoid_: Trading, energy, retail

**Time-of-use grid price** (sv: _Tidstariff_):
What the owner actually pays the grid per bought kWh. In the winter months it is an average that depends on when electricity was bought; in the summer months it is one price known in advance for the year.
_Avoid_: Actual grid price, invoice price

**Flat grid price** (sv: _Enkeltariff_):
What the owner would have paid the grid per bought kWh without the time-of-use tariff. Known in advance for a whole year.
_Avoid_: Normal tariff, market grid price

**Feed-in price** (sv: _Inmatning eldist_):
What the grid pays the owner per sold kWh. Known in advance for a whole year.
_Avoid_: Selling price (ambiguous with supply earnings)

**15-minute supply price** (sv: _Elhandel faktura_):
What the owner actually paid the retailer per bought kWh in a month, with prices set per quarter of an hour. Includes VAT but not the fixed monthly fee.
_Avoid_: Hourly price, spot price

**Variable supply price** (sv: _Elhandel marknad_):
What the owner would have paid per bought kWh in a month on an ordinary variable-price contract (_rörligt avtal_): GodEl's published total price for price area SE3, including VAT.
_Avoid_: Market price, spot price

**Tax reduction** (sv: _Skattereduktion_, formerly _60-öringen_):
A tax credit per sold kWh, set per year: 0.60 kr through 2025, 0 from 2026.
_Avoid_: Subsidy, green deduction (that lowers the investment)

**Winter month** (sv: _Vintermånad_):
November to March, when the time-of-use grid price differs from month to month. The other months are summer months.
_Avoid_: High season, peak month

### Gains

**Gain** (sv: _Intjänat_):
What the setup was worth in kronor over a period: solar gain, time-of-use gain, 15-minute gain and adjustments together. It can be negative.
_Avoid_: Profit, revenue, savings (as the total)

**Solar gain** (sv: _Solproduktion_, short _Sol_ among other gains):
The part of the gain that comes from produced electricity: self-used electricity valued at the flat grid price and the variable supply price, plus what sold electricity earned from the grid, the retailer and the tax reduction.
_Avoid_: Production (that is kWh)

**Supply earnings** (sv: _Tjänat elhandel_):
What the retailer paid the owner for sold electricity in a month, in kronor, as stated on the supply invoice.
_Avoid_: Sales, feed-in price

**Time-of-use gain** (sv: _Besparning tidstariff_, short _Tidstariff_ among other gains):
What bought electricity would have cost at the flat grid price minus what it cost at the time-of-use grid price.
_Avoid_: Battery savings

**15-minute gain** (sv: _Besparning timpris_, short _Timpris_ among other gains):
What bought electricity would have cost at the variable supply price minus what it cost at the 15-minute supply price.
_Avoid_: Hourly savings, battery savings

**Adjustment** (sv: _Övrig post_):
A dated amount, positive or negative, that counts towards the gain without coming from a month's electricity, such as payment for grid support services, a repair or a difference in fixed fees. Paying for an expansion is an investment instead.
_Avoid_: Correction, expense, other income

**Cost without the setup** (sv: _Kostnad utan anläggningen_):
What bought and self-used electricity together would have cost at the flat grid price and the variable supply price. Fixed fees are not included.
_Avoid_: Baseline, normal cost

**Cost with the setup** (sv: _Kostnad med anläggningen_):
What bought electricity actually cost minus everything sold electricity earned. Fixed fees and adjustments are not included.
_Avoid_: Actual cost, net cost

### Key figures

**Self-sufficiency** (sv: _Självförsörjning_):
Self-used electricity as a share of bought and self-used electricity together.
_Avoid_: Independence, self-use share

**Self-use share** (sv: _Egenanvändning_):
Self-used electricity as a share of produced electricity.
_Avoid_: Self-sufficiency, self-consumption

**Yearly return** (sv: _Årlig avkastning_):
The gain of the last 12 registered months as a share of all investments.
_Avoid_: ROI, interest, yield

### Months

**Registered month** (sv: _Registrerad månad_):
A finished calendar month for which the owner has entered every value. Only registered months count towards any total; the ongoing month can never be registered.
_Avoid_: Complete month, closed month, entry

**Yearly prices** (sv: _Årspriser_):
The prices known in advance for a calendar year: flat grid price, summer time-of-use grid price, feed-in price and tax reduction.
_Avoid_: Tariffs, settings

### Payback

**Investment** (sv: _Investering_):
A dated amount the owner paid for the setup or a later addition to it, such as more battery modules, after deductions such as grön teknik.
_Avoid_: Cost, expense

**Paid back** (sv: _Återbetalat_):
All gain so far as a share of all investments.
_Avoid_: ROI, return

**Estimated payback date** (sv: _Beräknat återbetald_):
The month when all investments would be paid back if gain continues at the pace of the last 12 registered months.
_Avoid_: Forecast, break-even
