import io
import unittest
from unittest.mock import AsyncMock,patch
import pandas as pd
from fastapi.testclient import TestClient
from app.main import app
from app import analysis,models

class AnalysisTests(unittest.TestCase):
    def setUp(self):
        self.df=pd.DataFrame({"Region":["A","B","A"],"Revenue":[100,200,-20],"Date":["2025-01-01","2025-02-01","2025-01-05"]})
    def test_sum(self):
        r=analysis.compute(self.df,"Revenue","Region","sum")
        self.assertEqual(r["overall"],280)
        self.assertEqual(r["groups"],[{"label":"B","value":200},{"label":"A","value":80}])
    def test_mean(self):
        self.assertEqual(analysis.compute(self.df,"Revenue","Region","mean")["groups"][1]["value"],40)
    def test_filter(self):
        r=analysis.compute(self.df,"Revenue","Region","sum","Region","A")
        self.assertEqual((r["rows"],r["overall"]),(2,80))
    def test_monthly(self):
        r=analysis.compute(self.df,"Revenue","Date","sum")
        self.assertTrue(r["chronological"])
        self.assertEqual(r["groups"][0]["label"],"2025-01")
    def test_count(self):
        self.assertEqual(analysis.compute(self.df,"","Region","count")["overall"],3)
    def test_null_values(self):
        df=pd.DataFrame({"group":["a","a","b"],"value":[1,None,None]})
        r=analysis.compute(df,"value","group","sum")
        self.assertEqual(r["overall"],1)
        self.assertEqual(r["valid_records"],1)
        self.assertEqual(len(r["groups"]),1)
    def test_xlsx(self):
        stream=io.BytesIO()
        self.df.to_excel(stream,index=False)
        self.assertEqual(len(analysis.read_data("demo.xlsx",stream.getvalue())),3)

class ApiTests(unittest.TestCase):
    def setUp(self):
        self.c=TestClient(app)
        self.d=self.c.post("/api/demo").json()
    def tearDown(self):
        self.c.close()
    def query(self):
        return {"metric":"Revenue_SAR","group":"Order_Date","aggregation":"sum","version":self.d["version"]}
    def test_demo(self):
        self.assertEqual(self.d["rows"],360)
        r=self.c.post("/api/analyze",json=self.query())
        self.assertEqual(r.status_code,200,r.text)
        self.assertAlmostEqual(r.json()["overall"],631736.60)
    def test_upload_csv(self):
        r=self.c.post("/api/dataset",files={"file":("data.csv",b"region,amount\nA,2\nB,3\n","text/csv")})
        self.assertEqual(r.status_code,200)
        v=r.json()["version"]
        self.assertEqual(self.c.post("/api/analyze",json={"metric":"amount","group":"region","aggregation":"sum","version":v}).json()["overall"],5)
    def test_cloud_consent(self):
        r=self.c.post("/api/insights",json={**self.query(),"question":"Analyze","provider":"openrouter"})
        self.assertEqual(r.status_code,400)
    def test_live_api_mock(self):
        with patch.object(models,"generate",AsyncMock(return_value="Computed result.")) as m:
            r=self.c.post("/api/insights",json={**self.query(),"question":"Analyze","provider":"ollama"})
        self.assertEqual(r.status_code,200)
        self.assertEqual(r.json()["provider"],"ollama")
        self.assertIn("631736.6",m.call_args.args[0][1]["content"])
    def test_cloud_fallback_mock(self):
        with patch.object(models,"generate",AsyncMock(side_effect=[models.ProviderError("offline"),"Cloud answer"])) as m:
            r=self.c.post("/api/insights",json={**self.query(),"question":"Analyze","provider":"auto","allow_cloud":True})
        self.assertEqual(r.json()["provider"],"openrouter")
        self.assertEqual([x.args[1] for x in m.call_args_list],["ollama","openrouter"])
    def test_old_version(self):
        self.c.post("/api/demo")
        self.assertEqual(self.c.post("/api/analyze",json=self.query()).status_code,409)
    def test_invalid_format(self):
        self.assertEqual(self.c.post("/api/dataset",files={"file":("bad.exe",b"bad","application/octet-stream")}).status_code,400)
    def test_cross_origin(self):
        self.assertEqual(self.c.get("/api/dataset",headers={"Origin":"https://example.com"}).status_code,403)
    def test_ui(self):
        self.assertIn("Performance overview",self.c.get("/").text)
        self.assertEqual(self.c.get("/assets/app.js").status_code,200)

if __name__=="__main__":
    unittest.main()
