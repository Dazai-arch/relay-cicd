# Relay: CI/CD with Jenkins, GitHub Actions and GitLab CI

Relay is a small Node.js (Express) web app that shows which build is currently
running: version, commit, branch, environment, uptime and live response time.
The pipelines build it, test it, package it into a Docker image and deploy it
to **staging** and then **production** namespaces of a **kind** Kubernetes cluster using **kubectl**. The page shows the pipeline that built it.

```
relay-cicd/
├── app.js, server.js        Express app + API (/api/health, /api/info)
├── public/                  Dashboard UI (HTML, CSS, JS)
├── test/app.test.js         Automated tests (Node built-in test runner)
├── Dockerfile               Image build with build metadata arguments
├── docker-compose.yml       One-command local run
├── scripts/k8s-deploy.sh    kubectl deploy + rollout check (Jenkins and GitHub Actions)
├── scripts/deploy.sh        Plain-Docker deploy script (not used by the kind pipelines)
├── k8s/                     Deployment, Services and Namespaces for kubectl
├── kind-config.yaml         kind cluster with host ports 8081 (staging) and 8082 (production)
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

## Step 2: Create the kind cluster

Requires Docker, `kind` and `kubectl`.

```bash
kind create cluster --config kind-config.yaml
kubectl apply -f k8s/namespaces.yaml
```

Test a manual deploy before using any pipeline:

```bash
docker build -t relay-cicd:local-1 .
kind load docker-image relay-cicd:local-1 --name relay
bash scripts/k8s-deploy.sh staging relay-cicd:local-1
curl localhost:8081/api/info
```

Staging is served on http://localhost:8081 and production on http://localhost:8082.

## Step 3: Put the project in Git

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
3. No server or secrets needed: each deploy job starts a temporary kind cluster on the runner (`helm/kind-action`), loads the image, runs `scripts/k8s-deploy.sh` and health-checks the Service with `kubectl port-forward`. Cloud runners cannot reach a cluster on your laptop, so the cluster is recreated per job.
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
3. Install `kubectl` and `kind` in Jenkins and give it access to your cluster:
   ```bash
   docker exec jenkins sh -c '
     ARCH=$(dpkg --print-architecture)
     curl -fsSLo /usr/local/bin/kubectl "https://dl.k8s.io/release/$(curl -fsSL https://dl.k8s.io/release/stable.txt)/bin/linux/$ARCH/kubectl"
     curl -fsSLo /usr/local/bin/kind "https://kind.sigs.k8s.io/dl/v0.27.0/kind-linux-$ARCH"
     chmod +x /usr/local/bin/kubectl /usr/local/bin/kind'
   docker network connect kind jenkins
   kind get kubeconfig --internal --name relay | docker exec -i jenkins sh -c \
     'mkdir -p /var/jenkins_home/.kube && cat > /var/jenkins_home/.kube/config'
   docker exec jenkins kubectl get nodes     # should list relay-control-plane
   ```
4. Create the job: *New Item → Pipeline*. Under Pipeline choose **Pipeline script from SCM**, SCM = Git,
   enter your repository URL (or `file:///path` mounted into the container), branch `*/main`, script path `Jenkinsfile`.
5. Click **Build Now**. The stage view shows Checkout, Build, Test, Package, Load Image into kind, Deploy to Staging.
6. At *Approve Production*, click **Deploy** in the stage view to continue.
7. Open http://localhost:8081 (staging) and http://localhost:8082 (production).
   To trigger builds on every push, add a GitHub/GitLab webhook to `http://<jenkins>/github-webhook/`,
   or rely on the built-in `pollSCM` trigger (every 2 minutes).

---

## Step 4: See the pipeline work end to end

1. Edit `public/index.html` (for example change the footer text).
2. `git commit -am "Update footer" && git push`.
3. Watch the stages run. After deploy, refresh the page: the version number and commit hash change,
   and the page shows which pipeline (Jenkins, GitHub Actions or GitLab CI) built it.
4. Break a test on purpose (change `status: 'ok'` in `app.js`), push, and confirm the pipeline stops
   at **Test** and nothing is deployed.

## Troubleshooting

| Problem | Fix |
|---|---|
| Jenkins: `kubectl` cannot connect | Run `docker network connect kind jenkins` and re-create the kubeconfig with `--internal` (step 3 above) |
| Pod stuck in `ErrImagePull` | The image was not loaded into kind: run `kind load docker-image <image> --name relay` |
| `docker: permission denied` in Jenkins | Run the container with `-u root` and mount `/var/run/docker.sock` as shown above |
| GitHub Actions cannot pull image | Check the `package` job pushed to GHCR and the repo has package read access |
| Page not reachable after deploy | Check `kubectl get svc -n staging` and that the cluster was created with `kind-config.yaml` |
| `npm ci` fails | Commit `package-lock.json` (included in this zip) |

## Useful kubectl commands

```bash
kubectl get pods -n staging
kubectl logs deploy/relay -n staging
kubectl rollout history deployment/relay -n production
kubectl rollout undo deployment/relay -n production    # roll back
kind delete cluster --name relay                       # clean up
```

> `.gitlab-ci.yml` still deploys with Docker-in-Docker and is unchanged.
