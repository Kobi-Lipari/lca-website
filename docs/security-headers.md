# Security headers: the report-only plan

The site sends a `Content-Security-Policy-Report-Only` header on every page
(`public/_headers`). A content security policy is a list of the places a page
may load scripts, pictures, frames and connections from. In report-only mode
the browser checks each load against the list and notes what the list would
have blocked, but it blocks nothing, so no visitor sees a change.

## The two-week plan

1. **Weeks 1 and 2: watch.** Leave the header report-only. Visit the pages
   people use (home, tournaments, clubs, membership checkout, donate, the map,
   sign in, the admin screens, the scanner) and read the reports as below.
2. **After two quiet weeks: decide.** If every report is something we expect
   or have fixed, change the header name to `Content-Security-Policy` in
   `public/_headers`. That is the only edit that makes it enforcing. If a
   report names a host the site really needs, add the host to the matching
   list first and watch another week.
3. **If a page breaks after that:** change the name back to
   `Content-Security-Policy-Report-Only`; the change takes effect on the next
   deploy.

## How to read the reports

There is no report collector yet, so reports show only in the browser's own
console: open the page, open the developer tools (F12), and look at the
Console tab. A line starting "[Report Only] Refused to load ..." names the
kind of load (script, image, connection, frame), the address, and which list
it fell outside of. Pictures from any https address are allowed on purpose, so
expect reports for scripts, connections and frames, not pictures.

What the list allows today: the site's own files; Cloudflare Turnstile
(`challenges.cloudflare.com`) as a script and frame; Google Maps
(`maps.googleapis.com`, `maps.gstatic.com`); Supabase (`*.supabase.co`, secure
and websocket) for sign-in; and a background worker for the scanner. Stripe is
reached by sending the browser to Stripe's own page, which the list does not
govern.

Browser extensions often cause reports of their own (a script from
`chrome-extension://...`); ignore those. Test in a private window with
extensions off to keep the picture clean.

## Not covered yet

`frame-ancestors` (who may frame the site) is left out because browsers ignore
it in report-only mode; add it when the header becomes enforcing.
