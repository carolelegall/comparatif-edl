# Demande de rétention zéro (ZDR) à Anthropic — brouillon du 15 décembre 2026

À envoyer via le formulaire https://claude.com/contact-sales (compléter les champs [entre crochets]).

---

Subject: Zero Data Retention request for a small French SaaS (property inspection reports)

Hello,

I am [prénom nom], founder of chiffrEDL ([nom de la société ou « in creation »]), a French web application for real-estate agencies. It compares the move-in and move-out inspection reports of a rental property ("états des lieux") and prepares the tenant charges and the security-deposit settlement, which the agency then reviews and validates.

I would like to request Zero Data Retention for my Claude API organization:
- Organization ID: [à copier depuis console.anthropic.com > Settings > Organization]
- Model: Claude Opus 5.5 (claude-opus-5-5), through the Messages API only, from our own back end (no browser calls).
- Features used: PDF and images sent inline (base64), structured outputs, adaptive thinking. We do not use the Files API, Batches, Managed Agents, code execution or message threads.

Why ZDR matters for us: the inspection reports contain personal data about tenants and landlords (names, addresses, photos of the home). We operate in France under the GDPR, our application and its data are hosted in France (OVHcloud), and our agency customers will expect a clear commitment that these documents are not stored by our AI provider.

Expected volume: we are currently testing on a few dozen files per month, and plan to open the service to agencies in 2027 (estimated [nombre] analyses per month in the first year, about 0.5 to 1 USD of API usage each).

Could you also confirm the Data Processing Addendum (DPA) that applies to our organization under your Commercial Terms, including the transfer mechanism for EU personal data?

Thank you very much,
[prénom nom]
chiffrEDL — https://comparatif-edl.fr
