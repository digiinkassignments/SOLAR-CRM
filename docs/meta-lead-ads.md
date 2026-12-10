# Meta Lead Ads: client setup

Open **Settings > Integrations > Meta Ads**. Existing credentials remain saved; leave password fields blank to keep them.

1. Click **Discover Pages**, select the business Pages, and **Save Meta settings**. If using a Page-only token, its existing Page remains available. An authorised business/user token is needed to discover additional Pages.
2. Choose **All current and future lead forms** to include future Instant Forms automatically. Alternatively, load forms and select specific ones. Save after changing your selection.
3. Use **Load forms > Map fields** for custom questions. Standard name/phone fields match automatically. Set the default mapping once, or override an individual form. Preview example answers, choose **Use this mapping**, then save the main settings.
4. Keep **Auto-sync enabled** and save. For a newly connected Page, use **Enable Page delivery** after saving. Existing connected Pages do not need to be re-subscribed. If asked, enter the existing Meta App ID in Connection settings; unrelated webhook subscriptions are preserved.
5. Click **Check connection**. This checks Page/form access. Submit an Instant Form with a real test name and valid Indian phone number, then check **Recent lead sync activity** and **Lead Management > Meta Ads Leads** to confirm delivery.
6. New submissions import as **New Lead**, source **Meta Ads**. Repeated submissions with an existing contact link to that record. Meta event replay does not create another lead.
7. Temporary failures retry automatically (up to six attempts). If an item needs attention, fix Page access or mapping, save, and use **Retry this lead**. Imported leads cannot be replayed through this action. Auto-sync pause retains already queued items.

Only Meta Instant Form lead submissions are covered. Ads that only open a website, Messenger or WhatsApp do not submit a Meta lead form to this integration.

Each company has separate encrypted credentials, Page/form selections and activity. Name and a valid Indian mobile number are required by the current CRM contact policy. Additional form answers can be retained in lead remarks.

Meta app approval, Page lead access and a configured signed `leadgen` webhook remain prerequisites. Meta can expire or revoke access; the client can update credentials in Connection settings. Approval does not itself connect a new Page. New forms on an already connected/subscribed Page need no developer changes when All forms is selected.

Official references: [Meta Lead Ads webhooks](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/webhooks-for-leadgen/), [Page forms](https://developers.facebook.com/docs/graph-api/reference/page/leadgen_forms/), [Page subscriptions](https://developers.facebook.com/docs/graph-api/reference/page/subscribed_apps/).

The Meta Ads Leads sidebar shortcut uses the existing Leads screen with source locked to Meta Ads. Search, pagination, cards/table and exports retain the filter. Reset clears other filters while retaining Meta Ads. Normal All Leads/Team Leads/Your Leads navigation remains available and existing role access still applies.
