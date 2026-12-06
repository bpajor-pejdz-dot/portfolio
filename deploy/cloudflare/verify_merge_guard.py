"""Check trigger/approval policy without contacting GitHub or any cloud service.

PyYAML BaseLoader keeps the GitHub workflow key "on" as a string.
"""
import pathlib
import unittest

import yaml


ROOT = pathlib.Path(__file__).resolve().parents[2]


def workflow(name):
    with (ROOT / ".github" / "workflows" / name).open(encoding="utf-8") as file:
        return yaml.load(file, Loader=yaml.BaseLoader)


class MergeGuardTest(unittest.TestCase):
    def test_no_legacy_deploy_on_push_merge_or_pull_request(self):
        gcp = workflow("deploy.yml")
        self.assertEqual(list(gcp["on"]), ["workflow_dispatch"])
        confirm = gcp["on"]["workflow_dispatch"]["inputs"]["confirm_legacy_gcp"]
        self.assertEqual(confirm["type"], "boolean")
        self.assertEqual(confirm["default"], "false")
        self.assertEqual(confirm["required"], "true")

    def test_manual_gcp_jobs_require_confirmation_on_upstream_main(self):
        jobs = workflow("deploy.yml")["jobs"]
        for job in ("changes", "deploy-staging", "terraform-plan", "terraform-apply", "deploy-production"):
            with self.subTest(job=job):
                policy = jobs[job]["if"]
                self.assertIn("github.event_name == 'workflow_dispatch' && inputs.confirm_legacy_gcp", policy)
                self.assertIn("github.repository == 'bpajor/portfolio'", policy)
                self.assertIn("github.ref == 'refs/heads/main'", policy)
                self.assertNotIn("DEPLOY_ENABLED", policy)

    def test_other_infrastructure_and_publish_actions_do_not_run_on_merge(self):
        for name in ("terraform-plan.yml", "terraform-apply.yml"):
            self.assertNotIn("push", workflow(name)["on"])
        pages = workflow("portfolio-pages.yml")
        self.assertNotIn("push", pages["on"])
        self.assertIn("github.event_name == 'workflow_dispatch'", pages["jobs"]["publish"]["if"])
        self.assertIn("pull_request", workflow("pr-ci.yml")["on"])


if __name__ == "__main__":
    unittest.main()
