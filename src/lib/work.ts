/**
 * Facts for /work, taken from each platform's live homepage on 2026-12-04 and from this site's existing project copy.
 * No metrics or client results beyond what those pages state.
 */

export type WorkDetail = {
  /** Matches `Project.name` in `@/lib/site`. */
  project: string;
  id: string;
  whatItIs: string;
  built: string;
  status: string;
};

export const WORK_DETAILS: WorkDetail[] = [
  {
    project: "UpScale.Build",
    id: "upscale-build",
    whatItIs:
      "Project controls software for property developers and client-side project managers. Budgets, progress claims, variations and site records sit together, so the team can see what is committed and check what is claimed.",
    built:
      "Noel founded UpScale.Build and built it, with web, iPhone and iPad interfaces. His project management practice, UpScale PM, uses it as its working record on its own delivery work.",
    status: "Live, with a free trial and free feasibility modelling.",
  },
  {
    project: "Surply",
    id: "surply",
    whatItIs:
      "A marketplace for surplus materials. Australian manufacturers list ingredients, raw materials and packaging, and buyers check the batch, quantity and available documents before they enquire.",
    built:
      "Built for Imaginelle. Noel led product direction, UX and interface design and did the full-stack build of the marketplace and the workflows around each material record.",
    status: "Live.",
  },
  {
    project: "Turnz",
    id: "turnz",
    whatItIs:
      "Turnover cleaning coordination for Sydney short-term rental hosts and independent cleaners. Hosts connect an iCal feed from Airbnb, Vrbo or Booking.com to import bookings and create turnover jobs, and each job brings the cleaning window, checklist and turnover photos together.",
    built: "Noel built the host and cleaner journeys.",
    status: "Live in Sydney.",
  },
  {
    project: "AgeLab",
    id: "agelab",
    whatItIs:
      "A custom Shopify storefront with a supplement formula builder for Australians. Shoppers choose ingredients and amounts and explore a capsule formula or a separate powder-sachet draft.",
    built: "Noel built the storefront and the formula builder.",
    status:
      "In development. The builder is open to try; nothing is on sale and choices are not saved.",
  },
  {
    project: "Nanify",
    id: "nanify",
    whatItIs:
      "Private nanny placement with separate household and nanny paths, designed around personal introductions rather than public profiles.",
    built: "Noel built the website and both intake paths.",
    status: "Live.",
  },
];

/** The practice Noel founded and leads. Its public tracker is a useful example of sourced, structured content. */
export const UPSCALE_PM = {
  id: "upscale-pm",
  name: "UpScale PM",
  label: "Client-side project management / NSW clubs",
  whatItIs:
    "A client-side project management practice for NSW registered clubs. Its website publishes a NSW club redevelopment tracker that lists 50 club projects with their approval path, status and, where a source states one, the cost. The list was checked against its sources on 1 December 2026.",
  role: "Noel founded and leads the practice.",
  url: "https://upscalepm.com.au/nsw-club-redevelopments",
  linkLabel: "See the NSW club redevelopment tracker",
};
