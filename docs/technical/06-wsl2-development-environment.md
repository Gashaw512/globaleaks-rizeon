# GlobaLeaks / RizeON Development Environment on WSL2

**Audience:** Developers and technical support  
**Environment:** Windows + Ubuntu WSL2  
**Purpose:** Local development and testing only  
**Status:** Based on the operator's supplied working notes; verify commands against the current checkout.

## 1. Purpose and separation from production

This guide describes the developer workstation environment. It is not the production deployment procedure.

The production server is documented as running the official GlobaLeaks APT package. WSL2 runs the source checkout and a local backend process for development/testing. Do not use real whistleblower submissions, production keys, production credentials or production database copies in an unsecured development environment.

## 2. Why localhost access previously failed

The backend was started with:

```bash
--ip 127.0.0.1
```

That binds the service to the WSL loopback interface. Depending on the WSL networking configuration, Windows may not be able to reach that listener through the expected path.

The operator's working development command uses:

```bash
--ip 0.0.0.0
```

This binds to all IPv4 interfaces in the WSL environment. It can make the service reachable from Windows, but it is broader exposure than loopback-only. Use only on a trusted workstation with firewall restrictions.

## 3. Start GlobaLeaks manually

```bash
cd ~/globaleaks-whistleblowing-software/backend
source env/bin/activate
bin/globaleaks -z -n --ip 0.0.0.0
```

Keep the terminal open while the foreground process runs. The command-line options should be checked against the current version's help output if startup behavior changes.

## 4. Verify the listener

In a second WSL terminal:

```bash
ss -tlnp | grep 8443
```

Expected for the documented Windows-access setup:

```text
LISTEN ... 0.0.0.0:8443
```

A listener on `127.0.0.1:8443` is loopback-only. Confirm the actual port and process rather than assuming 8443 if startup output changes.

Test from WSL:

```bash
curl -k https://127.0.0.1:8443
```

The `-k` option skips certificate validation and is for local self-signed development only. It is not appropriate as a production TLS verification practice.

## 5. Access from Windows

Open the development URL:

```text
https://localhost:8443
```

If WSL localhost forwarding is unavailable, retrieve the WSL address:

```bash
hostname -I
```

Then test from Windows PowerShell:

```powershell
curl.exe -vk https://<WSL-IP>:8443
```

Use the actual WSL address; it may change after WSL restart. Do not hard-code an example address.

## 6. Windows Firewall

The original notes propose this PowerShell rule:

```powershell
New-NetFirewallRule `
  -DisplayName "GlobaLeaks HTTPS 8443" `
  -Direction Inbound `
  -Protocol TCP `
  -LocalPort 8443 `
  -Action Allow
```

A broad inbound rule may permit more access than intended. Prefer a rule scoped to the required network profile and source address/interface, consistent with the workstation's WSL networking mode and organizational policy. Remove temporary rules when no longer needed.

Check the rule:

```powershell
Get-NetFirewallRule -DisplayName "GlobaLeaks HTTPS 8443"
```

## 7. Optional startup launcher

Create:

```bash
nano ~/start-globaleaks.sh
```

Example contents (adjust the home directory if needed):

```bash
#!/bin/bash
set -e
cd "$HOME/globaleaks-whistleblowing-software/backend"
source env/bin/activate
exec bin/globaleaks -z -n --ip 0.0.0.0
```

Make executable and run:

```bash
chmod 700 ~/start-globaleaks.sh
~/start-globaleaks.sh
```

Optional alias:

```bash
echo "alias globaleaks-start='~/start-globaleaks.sh'" >> ~/.bashrc
source ~/.bashrc
globaleaks-start
```

The launcher starts a foreground process; it does not create a production service or automatically run in the background.

## 8. Frontend development and build

The operator's supplied frontend procedure:

```bash
cd ~/globaleaks-whistleblowing-software/client
npm install
grunt build
```

Before relying on it, inspect `package.json`, the lockfile and Grunt tasks. Use the repository's documented locked dependency installation command when available. Record Node/npm versions and the generated output directory.

Never commit generated build output unless the repository explicitly requires it.

## 9. Troubleshooting checklist

### Is the process running?

```bash
ps -ef | grep '[g]lobaleaks'
```

### Is the expected port listening?

```bash
ss -tlnp | grep 8443
```

### Can WSL reach its own service?

```bash
curl -k https://127.0.0.1:8443
```

### Can Windows reach the service?

```powershell
curl.exe -vk https://localhost:8443
```

### What is the current WSL address?

```bash
hostname -I
```

Interpretation:
- No process: startup command, Python environment or runtime error.
- Process but no listener: startup/configuration failure or different configured port.
- Listener on loopback only: binding/network forwarding issue.
- WSL local curl works but Windows fails: WSL networking or Windows firewall.
- TCP/TLS succeeds but browser workflow fails: application, certificate, frontend or API issue.

Capture the exact error and relevant startup logs. Avoid sharing secrets, session cookies, real report content or private keys.

## 10. Stop and restart safely

Prefer stopping the process using the terminal in which it is running (Ctrl+C) and then restarting the launcher. Avoid broad commands such as `pkill -f globaleaks` unless the process has been identified precisely; they can terminate an unintended matching process.

After restarting WSL, run:

```bash
~/start-globaleaks.sh
```

Then verify the listener again.

## 11. Development security rules

- Use synthetic test data only.
- Do not copy production `/var/globaleaks`, keys or credentials into an ordinary workstation.
- Do not expose port 8443 to public networks.
- Restrict Windows Firewall access.
- Do not treat a self-signed certificate accepted by a browser as production TLS validation.
- Keep development dependencies and secrets out of production.
- Keep WSL changes and production changes in separate release procedures.

## 12. Related documents

- [Architecture and Codebase Map](01-architecture-and-codebase-map.md)
- [Production Deployment and Operations Guide](05-production-deployment-and-operations.md)
- [Upstream Compatibility Matrix](03-upstream-compatibility-matrix.md)
