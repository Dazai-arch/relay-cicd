# Relay: CI/CD with Jenkins, GitHub Actions and GitLab CI

Relay is a small Node.js (Express) web app that shows which build is currently
running: version, commit, branch, environment, uptime and live response time.
The pipelines build it, test it, package it into a Docker image and deploy it
to **staging** and then **production**. The page shows the pipeline that built it.

```
relay-cicd/
├── app.js, server.js        Express app + API (/api/health, /api/info)
├── public/                  Dashboard UI (HTML, CSS, JS)
├── test/app.test.js         Automated tests (Node built-in test runner)
├── Dockerfile               Image build with build metadata arguments
├── docker-compose.yml       One-command local run
├── scripts/deploy.sh        Deploy + health check script (used by Jenkins)
├── Jenkinsfile              Jenkins pipeline
├── .github/workflows/ci-cd.yml   GitHub Actions pipeline
└── .gitlab-ci.yml           GitLab CI pipeline
```

Pipeline stages (all three tools): **Build (install + lint) → Test → Package (Docker image) → Deploy staging → Deploy production (approval)**.

---

## Step 1: Run the app locally

Requires Node 18+.

```bash
npm install
npm test
npm start            # open http://localhost:3000
```

With Docker instead:

```bash
docker compose up --build     # open http://localhost:3000
```

## Step 2: Put the project in Git

```bash
git init -b main
git add . && git commit -m "Initial commit"
```

---

## Option A: GitHub Actions

1. Create an empty repo on GitHub and push:
   ```bash
   git remote add origin https://github.com/<you>/relay-cicd.git
   git push -u origin main
   ```
2. The workflow `.github/workflows/ci-cd.yml` starts automatically. Open the **Actions** tab.
   `build-and-test` (Node 18 and 20) and `package` (pushes the image to GitHub Container Registry) work with no setup.
3. No server or secrets needed: the deploy jobs pull the image, start it on the runner and run a health check.
4. Approval gate for production: **Settings → Environments → production → Required reviewers**, add yourself.
5. Make the image pullable: after the first run, GitHub profile → Packages → relay-cicd → set visibility or allow the repo access.
6. Open each deploy job log to see the health check and `/api/info` output.

## Option B: GitLab CI

1. Create a project on GitLab and push the code (same `git remote add` / `git push` steps).
2. The file `.gitlab-ci.yml` is picked up automatically. Open **Build → Pipelines**.
3. No variables needed: deploy jobs run the container in Docker-in-Docker and health-check it.
4. Shared runners must allow Docker-in-Docker. On self-managed runners, enable privileged mode.
5. Staging deploys automatically. In the pipeline view, click the **play** button on `deploy-production` to approve it.

## Option C: Jenkins (works fully on your laptop, no cloud needed)

1. Start Jenkins in Docker with access to the Docker daemon:
   ```bash
   docker run -d --name jenkins -p 8080:8080 -p 50000:50000 \
     -v jenkins_home:/var/jenkins_home \
     -v /var/run/docker.sock:/var/run/docker.sock \
     -u root jenkins/jenkins:lts-jdk17
   docker exec -u root jenkins sh -c "apt-get update && apt-get install -y docker.io curl nodejs npm"
   ```
2. Open http://localhost:8080, get the admin password with
   `docker exec jenkins cat /var/jenkins_home/secrets/initialAdminPassword`, then install suggested plugins.
3. (Optional) The pipeline uses Node and Docker installed inside the Jenkins container in step 1, so no extra plugin is needed.
4. Create the job: *New Item → Pipeline*. Under Pipeline choose **Pipeline script from SCM**, SCM = Git,
   enter your repository URL (or `file:///path` mounted into the container), branch `*/main`, script path `Jenkinsfile`.
5. Click **Build Now**. The stage view shows Checkout, Build, Test, Package, Deploy to Staging.
6. At *Approve Production*, click **Deploy** in the stage view to continue.
7. Open http://localhost:8081 (staging) and http://localhost:8082 (production).
   To trigger builds on every push, add a GitHub/GitLab webhook to `http://<jenkins>/github-webhook/`,
   or rely on the built-in `pollSCM` trigger (every 2 minutes).

---

## Step 3: See the pipeline work end to end

1. Edit `public/index.html` (for example change the footer text).
2. `git commit -am "Update footer" && git push`.
3. Watch the stages run. After deploy, refresh the page: the version number and commit hash change,
   and the page shows which pipeline (Jenkins, GitHub Actions or GitLab CI) built it.
4. Break a test on purpose (change `status: 'ok'` in `app.js`), push, and confirm the pipeline stops
   at **Test** and nothing is deployed.

## Troubleshooting

| Problem | Fix |
|---|---|
| `docker: permission denied` in Jenkins | Run the container with `-u root` and mount `/var/run/docker.sock` as shown above |
| Deploy job cannot pull image | Make the GHCR package or GitLab registry image accessible, or `docker login` on the server |
| Page not reachable after deploy | Open ports 8081 and 8082 in the server firewall or security group |
| `npm ci` fails | Commit `package-lock.json` (included in this zip) |
