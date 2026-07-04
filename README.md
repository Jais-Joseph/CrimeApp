# CRC NSW Crime Dashboard

Static single-page dashboard for the Community Restorative Centre (CRC), built with HTML, CSS, and vanilla JavaScript. The app fetches NSW recorded crime data directly from a published Google Sheet CSV, reshapes it in the browser, and renders interactive Plotly charts.

## Files

- `index.html`
- `styles.css`
- `script.js`

## Deploy to GitHub Pages

1. Create a GitHub repository and add these files to the repository root.
2. Push the repository to GitHub.
3. In GitHub, open `Settings` > `Pages`.
4. Under `Build and deployment`, set `Source` to `Deploy from a branch`.
5. Choose your default branch and the `/ (root)` folder, then save.
6. GitHub Pages will publish the dashboard as a static site with no build step.

## Local Preview

Open `index.html` in a browser, or serve the folder with any simple static server.

## Data Source

The dashboard currently loads this published CSV:

`https://docs.google.com/spreadsheets/d/e/2PACX-1vRcG4vwMfzcXx-L1BubkjtLJbJZUcygBLJd_TNseTX-M0s9oK522gWuLf3_flyydwb6ySFgnlUozBSG/pub?output=csv`

## Swap the CSV URL

Edit the `CSV_URL` constant near the top of `script.js` and replace it with another published CSV URL.

The CSV is expected to have this shape:

- `NSW Statistical Area` or a similar region column name
- `Offence category`
- `Subcategory`
- One column per month such as `Jan 1995`, `Feb 1995`, and so on

On load, the app converts the wide monthly columns into long-format rows with:

- `Region`
- `Offence category`
- `Subcategory`
- `Date`
- `Incident Count`
