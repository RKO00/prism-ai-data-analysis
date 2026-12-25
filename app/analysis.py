"""Read bounded tabular data and compute deterministic metrics."""
import io
import math
import re
import zipfile
from pathlib import Path
import pandas as pd

MAX_BYTES=10*1024*1024
MAX_ROWS=100_000
MAX_COLS=100

def read_data(filename, blob):
    if not blob or len(blob)>MAX_BYTES:
        raise ValueError("Choose a nonempty file up to 10 MB.")
    ext=Path(filename).suffix.lower()
    if ext==".csv":
        try:
            df=pd.read_csv(io.BytesIO(blob),nrows=MAX_ROWS+1,encoding="utf-8-sig")
        except UnicodeDecodeError:
            df=pd.read_csv(io.BytesIO(blob),nrows=MAX_ROWS+1,encoding="cp1256")
    elif ext==".xlsx":
        with zipfile.ZipFile(io.BytesIO(blob)) as z:
            if sum(x.file_size for x in z.infolist())>80*1024*1024:
                raise ValueError("Expanded workbook is too large.")
        df=pd.read_excel(io.BytesIO(blob),sheet_name=0,nrows=MAX_ROWS+1,engine="openpyxl")
    else:
        raise ValueError("Supported formats: CSV and XLSX.")
    if df.empty or len(df)>MAX_ROWS or len(df.columns)>MAX_COLS:
        raise ValueError("Limit: 100,000 rows and 100 columns; dataset must not be empty.")
    df.columns=[str(c)[:160] for c in df.columns]
    if len(set(df.columns))!=len(df.columns):
        raise ValueError("Column names must be unique.")
    return df

def date_values(series):
    try:
        return pd.to_datetime(series,errors="coerce",format="mixed",utc=True)
    except (ValueError,TypeError):
        return pd.to_datetime(series.astype(str),errors="coerce",utc=True)

def classify(df):
    result=[]
    for c in df.columns:
        s=df[c]
        if pd.api.types.is_datetime64_any_dtype(s):
            kind="date"
        elif pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_bool_dtype(s):
            kind="numeric"
        elif re.search(r"date|time|month|تاريخ|شهر",c,re.I) and s.notna().any() and date_values(s).notna().sum()/s.notna().sum()>=.8:
            kind="date"
        else:
            kind="category"
        result.append({"name":c,"kind":kind,"missing":int(s.isna().sum()),"unique":int(s.nunique(dropna=True))})
    return result

def clean_number(value):
    try:
        x=float(value)
        return round(x,6) if math.isfinite(x) else None
    except (ValueError,TypeError,OverflowError):
        return None

def cell(value):
    if pd.isna(value):
        return None
    if isinstance(value,(pd.Timestamp,)):
        return value.isoformat()
    if isinstance(value,(float,int)) and not isinstance(value,bool):
        return clean_number(value)
    return str(value)[:300]

def profile(df):
    columns=classify(df)
    return {
        "rows":len(df),"columns":len(df.columns),"missing":int(df.isna().sum().sum()),
        "duplicates":int(df.duplicated().sum()),"fields":columns,
        "preview":[[cell(v) for v in r] for r in df.head(12).itertuples(index=False,name=None)]
    }

def filter_options(df,column):
    if column not in df: raise ValueError("Unknown filter column.")
    if len(df[column].dropna().astype(str).unique())>500:
        raise ValueError("Choose a column with at most 500 distinct values.")
    return sorted(df[column].dropna().astype(str).unique().tolist())

def compute(df,metric,group,aggregation,filter_column=None,filter_value=None):
    kinds={c["name"]:c["kind"] for c in classify(df)}
    if group not in kinds: raise ValueError("Select a valid grouping field.")
    if aggregation not in ("sum","mean","count"): raise ValueError("Invalid aggregation.")
    if aggregation!="count" and kinds.get(metric)!="numeric":
        raise ValueError("Select a numeric field or use Count.")
    if filter_column:
        if kinds.get(filter_column)!="category": raise ValueError("Filter must use a categorical field.")
        df=df[df[filter_column].astype(str)==filter_value]
    labels=(date_values(df[group]).dt.strftime("%Y-%m") if kinds[group]=="date" else df[group].astype("string")).fillna("(Missing)")
    if aggregation=="count":
        series=labels.value_counts(sort=False)
        overall=len(df)
        records=len(df)
        mean=None; minimum=None; maximum=None
    else:
        numbers=pd.to_numeric(df[metric],errors="coerce").replace([float("inf"),float("-inf")],float("nan"))
        grouped=numbers.groupby(labels,sort=False)
        series=grouped.sum(min_count=1) if aggregation=="sum" else grouped.mean()
        overall=numbers.sum(min_count=1) if aggregation=="sum" else numbers.mean()
        records=int(numbers.notna().sum())
        mean=clean_number(numbers.mean());minimum=clean_number(numbers.min());maximum=clean_number(numbers.max())
    series=series.dropna()
    chronological=kinds[group]=="date"
    series=series.sort_index() if chronological else series.sort_values(ascending=False)
    groups_total=len(series)
    # Limit displayed rows; do not silently pretend these are all groups.
    series=series.tail(24) if chronological else series.head(15)
    groups=[{"label":str(k)[:160],"value":clean_number(v)} for k,v in series.items() if clean_number(v) is not None]
    return {"metric":metric if aggregation!="count" else "Rows","group":group,"aggregation":aggregation,
            "rows":len(df),"valid_records":records,"overall":clean_number(overall),"average":mean,
            "minimum":minimum,"maximum":maximum,"groups":groups,"groups_total":groups_total,
            "chronological":chronological,"filter":{"column":filter_column,"value":filter_value} if filter_column else None}
