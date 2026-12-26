"""41・10・12・14 の実データ（claude_activity.py）のテスト。py -m unittest tests.test_activity
わざと秘密の入った会話記録を作り、画面へ送るまとめに「取らないもの」が1つも残らないことを確かめる。"""
import json, os, shutil, sys, tempfile, time, unittest
from datetime import datetime, timezone

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import collectors, claude_activity as act

SECRETS = ["C:\\Users\\someone\\secret-folder", "rm -rf /important", "https://private.example.com/token?x=1", "ひみつの検索語",
           "SECRET_RESULT_BODY", "会話の本文のひみつ", "子への指示のひみつ", "sk-ant-THISISFAKE", "toolu_PRIVATE"]
SID = "11111111-2222-3333-4444-555555555555"


def iso(t): return datetime.fromtimestamp(t, timezone.utc).isoformat().replace("+00:00", "Z")


class ActivityPrivacy(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.proj = os.path.join(self.tmp, "C--Users-someone-myapp")
        os.makedirs(os.path.join(self.proj, SID, "subagents"))
        now = time.time()
        base = {"cwd": SECRETS[0], "sessionId": SID, "gitBranch": "main"}
        lines = [
            {**base, "type": "user", "timestamp": iso(now - 60), "message": {"role": "user", "content": SECRETS[5]}},
            {**base, "type": "assistant", "timestamp": iso(now - 50), "message": {"id": "m1", "model": "claude-opus-5-5",
             "usage": {"input_tokens": 10, "output_tokens": 2000},
             "content": [{"type": "text", "text": SECRETS[5]},
                         {"type": "tool_use", "id": "toolu_PRIVATE", "name": "Bash", "input": {"command": SECRETS[1]}},
                         {"type": "tool_use", "id": "t2", "name": "WebFetch", "input": {"url": SECRETS[2]}},
                         {"type": "tool_use", "id": "t3", "name": "mcp__5c0d9e18-a864-4ffc-894f-c39062db8afe__run_query", "input": {"q": SECRETS[3]}},
                         {"type": "tool_use", "id": "t4", "name": "Agent", "input": {"description": SECRETS[6], "prompt": SECRETS[6], "subagent_type": "researcher"}}]}},
            # 失敗した結果（中身は秘密）と、中身の文字列の中に is_error の文字がある成功の結果
            {**base, "type": "user", "timestamp": iso(now - 45), "toolUseResult": {"stdout": SECRETS[4]}, "message": {"role": "user", "content": [
                {"type": "tool_result", "tool_use_id": "toolu_PRIVATE", "content": SECRETS[4], "is_error": True},
                {"type": "tool_result", "tool_use_id": "t2", "content": '{"is_error":true} ' + SECRETS[7]}]}},
        ]
        with open(os.path.join(self.proj, SID + ".jsonl"), "w", encoding="utf-8") as f:
            for d in lines: f.write(json.dumps(d, ensure_ascii=False) + "\n")
        kid = os.path.join(self.proj, SID, "subagents", "agent-abc123")
        with open(kid + ".jsonl", "w", encoding="utf-8") as f:
            f.write(json.dumps({**base, "agentId": "abc123", "isSidechain": True, "type": "assistant", "timestamp": iso(now - 40),
                                "message": {"id": "k1", "model": "claude-sonnet-5-5", "usage": {"output_tokens": 500},
                                            "content": [{"type": "tool_use", "id": "k-t1", "name": "Read", "input": {"file_path": SECRETS[0]}}]}}) + "\n")
        with open(kid + ".meta.json", "w", encoding="utf-8") as f:
            json.dump({"agentType": "researcher", "description": SECRETS[6], "toolUseId": "t4", "finished": True}, f, ensure_ascii=False)
        self._saved = (collectors.PROJ_DIR, collectors._read_apps)
        collectors.PROJ_DIR = self.tmp
        collectors._read_apps = lambda: [{"name": "マイアプリ", "state": "開発中", "dir": "c:\\users\\someone\\myapp"}]
        collectors._cl.update(files={}, rows=[], day=None, subs={})

    def tearDown(self):
        collectors.PROJ_DIR, collectors._read_apps = self._saved
        collectors._cl.update(files={}, rows=[], day=None, subs={})
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_no_forbidden_fields_and_marks_are_right(self):
        collectors.claude_tick()
        snap = collectors.snapshot()
        out = json.dumps({"a": snap["claude_act"], "s": snap["claude_sess"]}, ensure_ascii=False)
        for s in SECRETS + [SID, "abc123", self.tmp, "myapp", "5c0d9e18"]:
            self.assertNotIn(s, out, f"送ってはいけないものが入っている: {s}")
        # 29 も、作業フォルダーの名前でなくアプリ名だけ
        self.assertEqual([x["app"] for x in snap["claude"]["active"]], ["マイアプリ"])
        cl = json.dumps(snap["claude"], ensure_ascii=False)
        for s in SECRETS + [SID, "myapp", "someone"]: self.assertNotIn(s, cl)
        collectors._read_apps = lambda: []   # 一覧に無いフォルダーは「その他」（setUp の控えで元に戻る）
        collectors.claude_tick()
        self.assertEqual([x["app"] for x in collectors.snapshot()["claude"]["active"]], ["その他"])
        a = snap["claude_act"]["sessions"][0]
        self.assertEqual(a["app"], "マイアプリ")
        cats = sorted(m[1] for m in a["marks"])
        self.assertEqual(cats, ["agent", "cmd", "mcp", "web"])
        errs = {m[1]: m[2] for m in a["marks"]}
        self.assertEqual(errs["cmd"], 1)   # Bash だけが失敗
        self.assertEqual(errs["web"], 0)   # 中身に '{"is_error":true}' と書いてあっても成功のまま
        k = a["kids"][0]
        self.assertEqual((k["type"], k["model"], k["ok"]), ("researcher", "Sonnet", True))
        sess = snap["claude_sess"][0]
        self.assertTrue(sess["real"])
        self.assertLessEqual(sess["began"], sess["t0"])  # 最初の記録の時刻（10 の司令役の経過時間。窓の始まり t0 より前か同じ）
        self.assertEqual([e["task"] for e in sess["events"]], ["親の会話", "researcher"])
        self.assertEqual(sess["events"][1]["tools"], ["read"])
        self.assertEqual(sess["events"][0]["tokens_k"], 2.0)


class SessionCount(unittest.TestCase):
    """41 は最近の 6 会話だけを並べて数え（ACT_MAX）、10〜27 には 8 会話を送る（SESS_MAX。右クリックの「映す会話」）"""

    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        proj = os.path.join(self.tmp, "C--Users-someone-myapp")
        os.makedirs(proj)
        now = time.time()
        for i in range(10):  # i が小さいほど新しい会話
            sid = f"{i:08d}-2222-3333-4444-555555555555"
            d = {"sessionId": sid, "type": "assistant", "timestamp": iso(now - 100 - i * 10),
                 "message": {"id": f"m{i}", "model": "claude-opus-5-5", "usage": {"output_tokens": 10},
                             "content": [{"type": "tool_use", "id": f"t{i}", "name": "Bash", "input": {}}]}}
            p = os.path.join(proj, sid + ".jsonl")
            with open(p, "w", encoding="utf-8") as f: f.write(json.dumps(d) + "\n")
            os.utime(p, (now - i * 10, now - i * 10))
        self._saved = (collectors.PROJ_DIR, collectors._read_apps)
        collectors.PROJ_DIR = self.tmp
        collectors._read_apps = lambda: []
        collectors._cl.update(files={}, rows=[], day=None, subs={})

    def tearDown(self):
        collectors.PROJ_DIR, collectors._read_apps = self._saved
        collectors._cl.update(files={}, rows=[], day=None, subs={})
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_counts(self):
        collectors.claude_tick()
        snap = collectors.snapshot()
        self.assertEqual(len(snap["claude_act"]["sessions"]), act.ACT_MAX)
        self.assertEqual(snap["claude_act"]["counts"], {"cmd": act.ACT_MAX})  # 7 番目より古い会話の道具は数えない
        self.assertEqual(len(snap["claude_sess"]), act.SESS_MAX)
        self.assertEqual(len({s["_file"] for s in snap["claude_sess"]}), act.SESS_MAX)


class Category(unittest.TestCase):
    def test_table(self):
        c = act.category
        self.assertEqual(c("Grep"), ("read", "READ"))
        self.assertEqual(c("NotebookEdit"), ("write", "WRITE"))
        self.assertEqual(c("PowerShell"), ("cmd", "CMD"))
        self.assertEqual(c("mcp__Claude_Browser__navigate")[0], "browser")
        self.assertEqual(c("mcp__claude-in-chrome__computer")[0], "browser")
        self.assertEqual(c("mcp__plugin_small-business_gmail__send_message"), ("mcp", "GMAIL"))
        self.assertEqual(c("mcp__9677184d-6ea3-42b1-813e-fe7d2f7be549__search"), ("mcp", "MCP"))
        self.assertEqual(c("Workflow")[0], "agent")
        self.assertEqual(c("Skill")[0], "other")
        self.assertEqual(c(None)[0], "other")


if __name__ == "__main__":
    unittest.main()
