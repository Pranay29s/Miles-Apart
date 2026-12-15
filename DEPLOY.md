# Deploying Game Hub to AWS

Every push to `main` runs the pipeline in `.github/workflows/ci-cd.yml`:

1. **Test**: installs packages, runs `npm test`, and builds the Docker image.
2. **Deploy** (only on `main`, once the server is set up): pushes the image to GitHub Container
   Registry, copies `deploy/` to the EC2 server over SSH, restarts with `docker compose`, then
   checks `https://<your domain>/healthz`.

On the server, [Caddy](https://caddyserver.com) sits in front of the app and gets a free HTTPS
certificate from Let's Encrypt automatically. It also passes WebSockets through, which Socket.IO
needs.

```
Friend's browser --HTTPS--> EC2 server [ Caddy :443 --> app container :3000 ]
```

## One-time setup

You only do this once. No Terminal needed.

### 1. Create an AWS account

1. Go to https://aws.amazon.com and click **Create an AWS account**. Choose the **Free plan**.
   New accounts get free credits for 6 months, and the free plan won't charge your card unless
   you choose to upgrade.
2. After signing in, search for **Billing** at the top and turn on a budget alert
   (Billing > Budgets > Create budget > "Zero spend budget") so you get an email if anything
   ever costs money.

### 2. Launch the server (EC2)

1. In the AWS console, pick a region near you and your friends (top right, for example
   **US East (N. Virginia)**).
2. Search for **EC2**, open it, and click **Launch instance**.
3. Fill in:
   - **Name**: `game-hub`
   - **Application and OS image**: **Ubuntu**, "Ubuntu Server 24.04 LTS" (Free tier eligible)
   - **Instance type**: `t3.micro` (Free tier eligible)
   - **Key pair**: click **Create new key pair**, name it `game-hub-deploy`, type **ED25519**,
     format **.pem**, then **Create**. A file `game-hub-deploy.pem` downloads. Keep it private.
   - **Network settings**: tick **Allow SSH traffic from Anywhere**, **Allow HTTPS traffic from
     the internet**, and **Allow HTTP traffic from the internet**.
   - **Advanced details > User data**: paste the whole contents of `deploy/setup-server.sh`.
4. Click **Launch instance**.

### 3. Give it a fixed address (Elastic IP)

Without this, the server's address changes whenever it restarts.

1. In EC2, open **Elastic IPs** (left menu, under Network & Security) > **Allocate Elastic IP
   address** > **Allocate**.
2. Select the new address > **Actions > Associate Elastic IP address** > pick the `game-hub`
   instance > **Associate**.
3. Write down the address, for example `3.15.22.8`.

### 4. Pick your web address

Free option, no domain needed: take the IP from step 3, replace the dots with dashes, and add
`.sslip.io`. For `3.15.22.8` that's `3-15-22-8.sslip.io`. It already points at your server.

If you buy a domain later (for example on Route 53, Namecheap or Cloudflare), add an **A record**
pointing to the Elastic IP and use that domain instead.

### 5. Give GitHub the keys (repository secrets)

On GitHub, open the repository > **Settings > Secrets and variables > Actions**.

On the **Secrets** tab, click **New repository secret** for each:

| Name | Value |
| --- | --- |
| `EC2_HOST` | The Elastic IP, for example `3.15.22.8` |
| `EC2_USER` | `ubuntu` |
| `EC2_SSH_KEY` | The whole contents of `game-hub-deploy.pem`. On a Mac, right-click the file > Open With > TextEdit, select all, copy, and paste, including the `BEGIN` and `END` lines. |

On the **Variables** tab, click **New repository variable** for each:

| Name | Value |
| --- | --- |
| `DOMAIN` | Your address from step 4, for example `3-15-22-8.sslip.io` |
| `DEPLOY_ENABLED` | `true` |

Never paste the `.pem` key anywhere else, including chat.

### 6. Deploy

Go to the repository's **Actions** tab > **CI/CD** > **Run workflow** (or push any change to
`main`). When it finishes green, open `https://<your domain>` and share room links from there.

## Day to day

- Change code, push to `main`, and it deploys itself in a few minutes.
- Pull requests run the tests only, so you see if something broke before merging.
- Rooms live in memory, so each deploy clears any games in progress.

## Costs

`t3.micro` and its public IP are covered by the AWS free plan credits for the first 6 months.
After that, expect roughly $8 to $12 a month if you keep it running. To stop all charges,
terminate the instance and release the Elastic IP in the EC2 console.
