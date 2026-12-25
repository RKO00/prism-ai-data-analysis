# Prism — AI Data Analysis Dashboard

A local-first business analytics workspace that converts CSV and Excel datasets into computed metrics, interactive visualizations, and optional AI interpretations in Arabic or English.

**Author:** Rakan Ibrahim · [GitHub](https://github.com/RKO00)
## Dashboard Preview

<img width="1891" height="907" alt="لقطة شاشة 2026-12-26 004148" src="https://github.com/user-attachments/assets/8ec234f9-01a2-48fa-b142-238d06b7e353" />

<img width="1890" height="902" alt="لقطة شاشة 2026-12-26 004307" src="https://github.com/user-attachments/assets/913c7fe9-55c2-4c81-bb07-88ec7c3be35d" />

## Features

- Import CSV and XLSX datasets; first worksheet only for Excel.
- Profile rows, columns, missing values, duplicates, and column types with Pandas.
- Group by a categorical field or month, calculate sum, mean or count, and filter by a categorical value.
- Visualize actual computed values using line and bar charts, and export the displayed groups to CSV.
- Generate explanations of computed aggregates with Ollama or OpenRouter; export AI insights.
- Explicit cloud consent, optional local-to-cloud fallback, and a fictional sales dataset that loads instantly.

## Architecture

```mermaid
flowchart LR
    A[CSV / XLSX] --> B[Pandas data profiling]
    B --> C[Filtering and aggregation]
    C --> D[Interactive dashboard]
    C --> E[Computed aggregate payload]
    E --> F[Ollama or OpenRouter]
    F --> G[AI interpretation]
```

The AI is not used to calculate KPIs. Pandas calculates them deterministically. Only the selected aggregate results, labels and question are sent to the chosen generation provider; raw rows are not sent.

## Quick start on Windows

Python 3.11 or 3.12 recommended. Ollama and qwen2.5:3b are only required for local AI generation; charts work without Ollama.

Open PowerShell in the extracted project folder:

```powershell
powershell -ExecutionPolicy Bypass -File .\start.ps1
```

Open http://127.0.0.1:8002. The default fictional sales dataset contains 360 rows and the sum of Revenue_SAR is SAR 631,736.60. Use the filters to explore. Test the Arabic AI summary after ensuring Ollama is running. The app listens only on loopback.

### Optional cloud model

The startup script creates .env from .env.example. Set OPENROUTER_API_KEY locally, and optionally set OPENROUTER_MODEL to an available model. Restart the server. Select OpenRouter or Local → Cloud and enable consent for the question, aggregates, and group labels to leave the machine. Model availability and costs may vary.

### Restart

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8002
```

## API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /api/dataset | Dataset profile and preview |
| POST | /api/dataset | Import CSV or XLSX |
| POST | /api/demo | Restore fictional demo |
| GET | /api/filter | Allowed category values |
| POST | /api/analyze | Deterministic aggregation |
| POST | /api/insights | AI interpretation of aggregates |
| GET | /docs | Interactive API documentation |

## Manual demo verification

With the fictional 360-row sales dataset, the dashboard displayed SAR 631,736.60 in total revenue. Both Ollama and OpenRouter generated Arabic interpretations in a local browser session. Ollama misidentified the lowest-revenue region in one observed response; OpenRouter correctly ranked all four regions in a separate run with the Region grouping selected. This is an observed demo, not a general accuracy benchmark. AI output is currently displayed as plain text.

## Tests

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

The tests cover deterministic numeric calculations, filters, Excel extraction, CSV upload, demo totals, API validation, and mocked model calls. Live providers require local configuration.

## Limitations and privacy

This is a single-user local portfolio application, not a production multi-tenant BI service. Datasets remain in memory until another dataset is loaded or the process exits. Files can be up to 10 MB, 100,000 rows and 100 columns. Numeric columns are inferred by Pandas; dates are grouped by month when detected. The chart displays up to 24 recent monthly groups or 15 highest non-date groups; group export contains those displayed groups, not all raw rows. Document labels may contain sensitive information, so cloud consent is required. AI text may be incorrect; verify it against the computed results. Use fictional data for public screenshots and never upload your .env.

## Structure

```
app/
  analysis.py
  config.py
  main.py
  models.py
  web/
samples/demo_sales.csv
tests/test_app.py
.env.example
.gitignore
requirements.txt
start.ps1
START_HERE_AR.md
```
