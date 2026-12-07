# spring-entra-demo

API Spring Boot pour un frontend séparé, authentifiée par Bearer JWT via OAuth2 Resource Server. Le frontend Angular séparé propose une connexion locale et un accueil de vérification API. Le profil optionnel `postgres` raccorde l’API à PostgreSQL et expose les référentiels des types, lieux d’audition et langues. Microsoft Entra sera intégré ultérieurement.

## Prérequis et vérifications

Java 21, Spring Boot 4.0.9 / Spring Security 7.0.8 (versions gérées par Boot), Maven 3.9.16 via Wrapper 3.3.4.

```sh
./mvnw --batch-mode --no-transfer-progress verify
```

Sous Windows utiliser `mvnw.cmd`. Le premier build nécessite Maven Central. La CI exécute la même commande. Les tests démarrent une API HTTP et un serveur JWKS locaux, génèrent des clés RSA éphémères et envoient de vrais JWT signés au vrai décodeur. Aucun mock d’authentification ni contact Microsoft.

## Développement local sans Docker

Cette section lance les processus directement sur la machine. Ne pas les lancer en même temps que Compose sur les mêmes ports. Depuis le dossier du projet, le simulateur nécessite Python 3 et OpenSSL dans le PATH. Premier terminal :

```sh
export DEV_IDENTITY_USERNAME=local-user
read -r -s -p "Mot de passe local (12 caractères minimum) : " DEV_IDENTITY_PASSWORD; printf '\n'
export DEV_IDENTITY_PASSWORD
python3 dev/identity_provider.py
```

Second terminal :

```sh
./mvnw spring-boot:run -Dspring-boot.run.profiles=local
```

Le simulateur écoute uniquement `127.0.0.1:9000`. `GET /jwks` publie la clé publique. **`POST /token`** vérifie les identifiants avant d’émettre un JWT dont la durée est configurée par `DEV_IDENTITY_TOKEN_TTL_SECONDS` (300 secondes par défaut), avec `api.read`, `hearing-types.read`, `hearing-types.write`, `hearing-venues.read`, `hearing-venues.write`, `languages.read` et `languages.write` ; `GET /token` ne délivre plus de jeton (`405`). Les clés privées restent temporaires et aucun jeton ni mot de passe n’est journalisé.

Il s’agit d’un compte de développement unique configuré par `DEV_IDENTITY_USERNAME` (défaut `local-user`) et `DEV_IDENTITY_PASSWORD` (obligatoire, 12 caractères minimum, sans valeur par défaut). Ce compte ne correspond ni à un utilisateur Ubuntu ni à un compte Microsoft. Aucun mot de passe n’est stocké en base ; il reste dans la configuration locale et la mémoire du simulateur. Ne pas réutiliser un vrai mot de passe personnel. Ce mécanisme n’est pas un serveur OAuth ni une authentification de production ; pas de création de compte, MFA, renouvellement ou révocation.

Depuis un autre terminal, le test interactif demande le mot de passe sans l’afficher, puis vérifie connexion et accès protégé sans afficher le JWT :

```sh
python3 dev/compose_smoke.py
```

Le script utilise les ports par défaut et `local-user`. Pour un autre compte, exporter `DEV_IDENTITY_USERNAME`. La CI fournit un mot de passe éphémère par variable d’environnement ; en terminal il est demandé si cette variable n’est pas définie. Le script ne charge pas `.env` : pour un utilisateur autre que `local-user`, exporter `DEV_IDENTITY_USERNAME` dans le terminal de test.

Contrat de connexion : `POST http://127.0.0.1:9000/token`, `Content-Type: application/json`, objet avec uniquement les champs texte `username` et `password`. Réponse valide : `200` avec `access_token`, `token_type: Bearer`, `expires_in` (durée configurée en secondes) et `scope: api.read hearing-types.read hearing-types.write hearing-venues.read hearing-venues.write languages.read languages.write`. Mauvais identifiants : `401` générique sans jeton. Les entrées mal formées sont rejetées. Le client ne peut choisir ni sujet, audience ni scope.


## Contrat de sécurité

| Route | Accès |
| --- | --- |
| `GET /public/ping` | Public, JSON `{"message":"pong"}` |
| `GET /api/message` | JWT valide et autorité `SCOPE_api.read` |
| `GET /api/hearing-types` et `GET /api/hearing-types/{id}` | Profil `postgres`, droit `hearing-types.read` |
| `POST /api/hearing-types`, `PUT /api/hearing-types/{id}`, `PUT /api/hearing-types/{id}/status` et `DELETE /api/hearing-types/{id}?version={version}` | Profil `postgres`, droit `hearing-types.write` |
| `GET /api/hearing-venues` et `GET /api/hearing-venues/{id}` | Profil `postgres`, droit `hearing-venues.read` |
| `POST /api/hearing-venues`, `PUT /api/hearing-venues/{id}` et `PUT /api/hearing-venues/{id}/status` | Profil `postgres`, droit `hearing-venues.write` |
| `GET /api/languages` et `GET /api/languages/{id}` | Profil `postgres`, droit `languages.read` |
| `POST /api/languages`, `PUT /api/languages/{id}/association` et `PUT /api/languages/{id}/status` | Profil `postgres`, droit `languages.write` |
| `GET /api/language-bases` et `GET /api/language-bases/{id}` ; `GET /api/geographic-regions` et `GET /api/geographic-regions/{id}` | Profil `postgres`, droit `languages.read` |
| `POST /api/language-bases`, `PUT /api/language-bases/{id}`, `PUT /api/language-bases/{id}/status` ; `POST /api/geographic-regions` et `PUT /api/geographic-regions/{id}` | Profil `postgres`, droit `languages.write` |
| Toute autre route ou méthode | Refusée par défaut |

Jeton absent/invalide : `401`. JWT valide sans scope requis : `403`. Seul RS256 est accepté avec une clé du JWKS configuré. Signature, issuer exact, audience et expiration obligatoire sont vérifiés ; `nbf` est vérifié s’il est présent. Tolérance d’horloge : 60 secondes. Les scopes `scope` ou `scp` deviennent des autorités `SCOPE_…`. L’identité n’accorde pas de permission sans règle explicite.

Hors profil `local`, ces variables sont obligatoires :

| Variable | Propriété |
| --- | --- |
| `JWT_ISSUER_URI` | `app.security.jwt.issuer` |
| `JWT_JWK_SET_URI` | `app.security.jwt.jwk-set-uri` |
| `JWT_AUDIENCE` | `app.security.jwt.audience` |

Le profil `local` utilise issuer `http://localhost:9000`, JWKS `http://localhost:9000/jwks`, audience `spring-entra-demo`. Ces défauts ne sont pas activés hors de ce profil. Ne jamais activer `local` en production. Le port API est externalisable par `SERVER_PORT`.

L’API est sans session, formulaire de login, Basic ou authentification par cookie. CSRF est désactivé pour ce contrat Bearer explicite ; revoir ce choix si des cookies d’authentification sont introduits. Aucun CORS permissif n’est ajouté avant de connaître l’origine du frontend. Ne jamais journaliser Authorization ou les JWT.

## Préparer Entra

Configurer l’issuer du tenant et de la version de jeton retenus, son JWKS et l’audience de l’API ; vérifier les scopes exposés. Utiliser des jetons d’accès, pas des ID tokens. Le simulateur ne prouve pas la compatibilité Entra : tenant, audience, scopes/rôles et validation réelle feront l’objet d’une tâche distincte.

Références : [Resource Server JWT Security 7.0](https://docs.spring.io/spring-security/reference/7.0/servlet/oauth2/resource-server/jwt.html), [Boot 4.0](https://docs.spring.io/spring-boot/4.0/system-requirements.html), [jetons d’accès Entra](https://learn.microsoft.com/en-us/entra/identity-platform/access-tokens).

Lire [AGENTS.md](AGENTS.md) et les fiches avant contribution. Ne pas fusionner ni déployer automatiquement.

## Docker Compose et VM Hyper-V

Le Compose de base démarre deux services : l’API et le simulateur local JWKS. PostgreSQL est optionnel via un second fichier, voir la section dédiée. Le frontend Angular est optionnel via `compose.frontend.yaml` ; voir le [guide frontend](docs/deployment/frontend.md). Cible : VM Ubuntu 26.04 LTS sous Hyper-V Windows, Docker 29.6.0 et Compose 5.1.4 :

```sh
test -f .env || cp .env.example .env  # conserve le fichier existant
chmod 600 .env
nano .env  # renseigner DEV_IDENTITY_PASSWORD avant le démarrage
docker compose config --quiet
docker compose up --build --wait --wait-timeout 180
```

Si `.env` existe déjà, le conserver et y ajouter `DEV_IDENTITY_PASSWORD` (12 caractères minimum), ainsi que `DEV_IDENTITY_USERNAME` si le compte doit différer de `local-user`. Entourer la valeur du mot de passe de quotes simples dans `.env` pour éviter l’interpolation de `$`. Ne pas afficher ou versionner ce fichier. Compose échoue si le mot de passe n’est pas renseigné.

Consulter le [guide Docker/Hyper-V](docs/deployment/docker-hyperv.md) pour les prérequis, l’accès depuis Windows, les ports et les vérifications. Aucun déploiement distant automatique ; ce Compose conserve une identité simulée de développement.

### Tests rapides sur la VM Ubuntu

Depuis le dossier du projet sur la VM, vérifier les conteneurs et l’API :

```sh
docker compose ps
curl --noproxy "*" -i http://127.0.0.1:8080/public/ping
curl --noproxy "*" -i http://127.0.0.1:8080/api/message
python3 dev/compose_smoke.py
```

Résultats attendus : conteneurs `healthy`, ping `200` avec `{"message":"pong"}`, route protégée sans jeton `401`, puis :

```text
Compose smoke check passed: public ping, Bearer rejection, public JWKS, local login and signed-token access
```

Le script demande le mot de passe local sans l’afficher et vérifie aussi l’accès protégé avec un vrai JWT signé sans afficher le jeton. Il nécessite Python 3 sur la VM ; les ports ci-dessus correspondent aux valeurs par défaut de Compose.

### Tunnel automatique via Hyper-V

La [procédure d’installation et de dépannage KVP](docs/deployment/docker-hyperv.md#récupérer-automatiquement-lip-hyper-v-et-ouvrir-le-tunnel) explique comment installer les outils Ubuntu et rétablir la remontée des IP si Hyper-V ne les affiche pas. Après cette préparation, dans PowerShell sur l’hôte Windows :

```powershell
& {
    $VmName = 'Ubuntu-26.04' # nom exact affiché par Get-VM
    $VmUser = 'jerome'
    # IPv4 privées : 10/8, 172.16/12 et 192.168/16 ; exclut IPv6 et 169.254/16.
    $Ipv4Octet = '(?:25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])'
    $PrivateIpv4Pattern = "^(?:10\.$Ipv4Octet\.$Ipv4Octet\.$Ipv4Octet|172\.(?:1[6-9]|2[0-9]|3[01])\.$Ipv4Octet\.$Ipv4Octet|192\.168\.$Ipv4Octet\.$Ipv4Octet)$"
    $VmIps = @(
        Get-VMNetworkAdapter -VMName $VmName -ErrorAction Stop |
            Select-Object -ExpandProperty IPAddresses |
            Where-Object { $_ -match $PrivateIpv4Pattern } |
            Sort-Object -Unique
    )

    if ($VmIps.Count -ne 1) {
        throw "Impossible de choisir une IPv4 privée unique ($($VmIps.Count) trouvée(s) : $($VmIps -join ', ')). Vérifier KVP et les interfaces, ou choisir manuellement l’adresse de la carte réseau de la VM."
    }

    Write-Host "Ouverture du tunnel vers $($VmIps[0])"
    ssh -N -o ExitOnForwardFailure=yes `
        -L 127.0.0.1:8080:127.0.0.1:8080 `
        -L 127.0.0.1:9000:127.0.0.1:9000 `
        -L 127.0.0.1:4200:127.0.0.1:4200 `
        "$VmUser@$($VmIps[0])"
}
```

Ce bloc réutilisable utilise le nom **Hyper-V** `Ubuntu-26.04`, différent du nom Ubuntu `ubuntu2604`. Il fonctionne sans élévation avec un compte autorisé à interroger Hyper-V, comme dans nos essais. Le filtre accepte `10.0.0.0/8`, `172.16.0.0/12` et `192.168.0.0/16`, notamment `10.194.213.217`, `172.20.10.9` et `192.168.1.46`, sans modification à chaque changement de réseau. Il exclut les adresses publiques, loopback, IPv6 et IPv4 autoattribuées `169.254.x.x`. S’il trouve plusieurs adresses, choisir explicitement l’interface ou utiliser la procédure manuelle ci-dessous ; ne pas prendre simplement la première. Saisir le mot de passe SSH et garder la fenêtre ouverte ; les tests Windows ci-dessous se font dans une seconde fenêtre. En cas d’accès Hyper-V impossible, utiliser la procédure manuelle suivante.

### Vérifier l’IP de la VM puis ouvrir le tunnel depuis Windows

**1. Dans Ubuntu**, depuis la console Hyper-V (ou une session SSH encore valide), relever les adresses IPv4 :

```sh
ip -4 -br address show scope global
ip route get 1.1.1.1
```

La seconde commande consulte la table de routage sans envoyer de requête à `1.1.1.1`. Repérer l’adresse après `src` et l’interface après `dev`, puis les comparer à la carte réseau de la VM affichée par la première commande. Ne pas choisir l’adresse de `docker0` ou d’un bridge `br-…`. Si la VM n’a pas de route par défaut, choisir dans la première commande l’adresse de sa carte reliée au commutateur Hyper-V accessible depuis Windows. `hostname -I` peut aussi lister les adresses, mais inclut parfois celles de Docker.

**2. Dans PowerShell sur Windows**, mettre à jour la variable avec l’IP constatée dans Ubuntu :

```powershell
$VmIp = '192.168.1.46' # exemple uniquement : remplacer par l’IPv4 actuelle relevée dans Ubuntu
$VmUser = 'jerome'    # adapter le compte Ubuntu si nécessaire
Test-NetConnection -ComputerName $VmIp -Port 22
```

`TcpTestSucceeded` doit être `True`. Cela vérifie que le port SSH répond à cette IP, pas l’identité de la machine : vérifier ensuite la clé hôte SSH. Si le test échoue, contrôler l’IP, l’accès réseau Hyper-V et le serveur SSH avant de chercher un problème Docker. Le nom Ubuntu `ubuntu2604` n’est pas nécessairement résolu par le DNS Windows. Une adresse attribuée par DHCP peut changer ; refaire cette vérification après un changement réseau ou un redémarrage.

**3. Dans la même fenêtre PowerShell**, ouvrir le tunnel en réutilisant ces variables :

```powershell
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:8080:127.0.0.1:8080 -L 127.0.0.1:9000:127.0.0.1:9000 "$VmUser@$VmIp"
```

Saisir le mot de passe **SSH Ubuntu** lorsqu’il est demandé : aucun caractère ne s’affiche pendant la saisie. Lors d’une première connexion à cette adresse, vérifier l’empreinte de la clé hôte avant de l’accepter. **Garder la fenêtre ouverte après authentification** ; l’absence de terminal est normale avec `-N`. Fermer la fenêtre ou faire `Ctrl+C` coupe le tunnel. Si un tunnel fonctionne déjà sur ces ports, le conserver au lieu d’en ouvrir un second.

**4. Dans une seconde fenêtre PowerShell sur Windows**, tester l’accès sans passer par un proxy :

```powershell
curl.exe --noproxy "*" -i http://127.0.0.1:8080/public/ping
curl.exe --noproxy "*" -i http://127.0.0.1:8080/api/message
```

Attendus : `200` pour le ping et `401` pour la route protégée sans jeton. Dans le navigateur, ouvrir explicitement :

```text
http://127.0.0.1:8080/public/ping
```

L’adresse `127.0.0.1` du navigateur désigne Windows : avec les ports liés à la boucle locale de la VM, le tunnel doit être ouvert pour que cette URL fonctionne. Le ping affiche du JSON, pas une application graphique. En cas d’échec, vérifier d’abord le ping depuis Ubuntu, puis ajouter `-v` avant `-N` dans la commande SSH pour diagnostiquer le tunnel. Les ports indiqués supposent les valeurs par défaut de `.env` ; si `API_PORT` ou `IDENTITY_PORT` changent, adapter les ports de destination du tunnel et les tests sur Ubuntu. Ne pas ajouter de trace HTTP contenant un jeton.

### Connexion simulée depuis PowerShell

Après ouverture du tunnel SSH, procéder en **deux étapes séparées** dans la seconde fenêtre PowerShell. D’abord exécuter cette commande seule et terminer la saisie :

```powershell
$credential = Get-Credential -UserName 'local-user' -Message 'Compte du simulateur local'
```

Adapter `local-user` si `DEV_IDENTITY_USERNAME` a été changé. Ensuite coller le bloc complet, y compris l’enveloppe `& { ... }`, pour empêcher l’exécution prématurée de `try/catch` avant son `finally` :

```powershell
& {
    try {
        $body = @{
            username = $credential.UserName
            password = $credential.GetNetworkCredential().Password
        } | ConvertTo-Json

        $login = Invoke-RestMethod `
            -Method Post `
            -Uri 'http://127.0.0.1:9000/token' `
            -ContentType 'application/json; charset=utf-8' `
            -Body ([System.Text.Encoding]::UTF8.GetBytes($body)) `
            -ErrorAction Stop

        Invoke-RestMethod `
            -Uri 'http://127.0.0.1:8080/api/message' `
            -Headers @{ Authorization = "Bearer $($login.access_token)" } `
            -ErrorAction Stop
    }
    catch {
        if ($null -ne $_.Exception.Response) {
            Write-Host "Requête refusée : HTTP $([int]$_.Exception.Response.StatusCode)"
        }
        else {
            Write-Host "Échec de la requête sans réponse HTTP : vérifier le tunnel et les services."
        }
    }
    finally {
        Remove-Variable body, login -ErrorAction SilentlyContinue
        Remove-Variable credential -Scope 1 -ErrorAction SilentlyContinue
    }
}
```

Avec un mauvais mot de passe, la réponse attendue est `Requête refusée : HTTP 401`, sans appel à la route protégée. Recommencer depuis `Get-Credential` pour un nouvel essai.

Saisir le mot de passe du simulateur défini dans `.env`, pas celui de SSH. La réponse attendue contient `message: authenticated`. Ne pas afficher `$body` ou `$login`, ni activer de traces HTTP/transcription : ils contiennent des données sensibles. Le navigateur seul ne fournit pas de Bearer à `/api/message` ; une connexion par formulaire nécessiterait une interface cliente, hors périmètre actuel. Garder les échanges dans le tunnel SSH ou utiliser HTTPS au-delà du laboratoire.

## Application de planification des auditions — cadrage

Le [modèle métier révisé](docs/domain/audition-planning.md) place l’audition au centre : numéro de dossier externe alphanumérique (10 caractères maximum), langues, minorité, demande d’auditoire, type et lieu sont portés par chaque audition, sans fiche autonome de personne. Il décrit aussi le contexte dossier, les intervenants, disponibilités, préférences et règles de confirmation. Il distingue les règles validées des décisions encore ouvertes et propose les premiers scénarios d’acceptation.

Le frontend Angular est en place sous la responsabilité du [spécialiste Angular](docs/agents/angular-developer.md). Les API des types, lieux et langues, leur persistance et leurs écrans Angular FR/DE/IT sont implémentés. Le socle permet la connexion et les référentiels sont accessibles dans Paramètres ; les auditions et les fonctions de planification restent à développer.

Le [découpage de la première tranche](docs/domain/first-slice-hearing-types.md) précise les petites PR prévues pour les types d’audition, PostgreSQL et l’interface Angular, ainsi que les décisions métier encore à confirmer.

## PostgreSQL et API des types d’audition

Le Compose de base conserve le mode API/JWT sans base. Avec `compose.postgres.yaml`, le profil `postgres` active JDBC, les migrations Flyway et les routes des types d’audition. Consulter le [contrat API](docs/api/hearing-types.md).

Après mise à jour du dépôt, conserver le `.env` existant. Renseigner `POSTGRES_PASSWORD` s’il manque et ajouter **deux mots de passe locaux distincts**, `APP_DB_PASSWORD` et `DB_MIGRATION_PASSWORD` (voir `.env.example`). Les valeurs réelles restent privées ; entourer chaque valeur de quotes simples. Conserver les paramètres du simulateur et sauvegarder la base avant la mise à jour :

```sh
bash dev/postgres_backup.sh "backups/auditions-$(date -u +%Y-%m-%d_%H-%M-%SZ).dump"
```

Démarrer PostgreSQL puis préparer les comptes et le schéma sur le volume existant :

```sh
docker compose -f compose.yaml -f compose.postgres.yaml config --quiet
docker compose -f compose.yaml -f compose.postgres.yaml up -d --wait --wait-timeout 120 postgres
bash dev/postgres_prepare.sh
```

Pour reconstruire et démarrer **les trois services**, puis les vérifier depuis Ubuntu :

```sh
docker compose -f compose.yaml -f compose.postgres.yaml up --build --wait --wait-timeout 180
docker compose -f compose.yaml -f compose.postgres.yaml ps
python3 dev/compose_smoke.py
docker compose -f compose.yaml -f compose.postgres.yaml exec -T postgres sh -c 'psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT current_database(), version();"'
```

Les trois services doivent être `healthy`. Le smoke test demande le mot de passe du **simulateur** et vérifie l’authentification HTTP ; la dernière commande vérifie PostgreSQL séparément. Elle doit afficher la base configurée (`auditions` par défaut) et PostgreSQL 18.6. La table `auditions.hearing_type` et l’historique Flyway sont créés au démarrage de l’API. La liste des types est initialement vide, sans donnée métier inventée. Utiliser les deux fichiers Compose pour afficher les trois services ; `docker compose ps` seul concerne la configuration de base.

Le [guide PostgreSQL](docs/deployment/postgresql.md) explique le volume persistant, les vérifications SQL, les sauvegardes et la restauration dans une base de contrôle. Ne pas supprimer les volumes lors des mises à jour ; modifier le mot de passe dans `.env` ne le change pas dans une base déjà initialisée.

Le script de préparation fonctionne aussi sur une base déjà initialisée : il crée les comptes dédiés et réapplique leurs mots de passe depuis la configuration. Il n’efface aucune donnée. La migration s’exécute ensuite avec `auditions_migrator` ; les requêtes de l’API utilisent `auditions_app`, sans droits d’administration. Ne pas démarrer l’API raccordée avant cette préparation. Voir le [guide PostgreSQL](docs/deployment/postgresql.md) pour la reprise et les limites de ce laboratoire.

Pour tester la consultation/création/modification depuis Windows avec le tunnel existant, suivre le [parcours PowerShell](docs/api/hearing-types.md#test-depuis-windows). Le [socle Angular de connexion](docs/deployment/frontend.md) est disponible ; l’[écran des types d’audition](docs/frontend/hearing-types.md) permet leur consultation, création, modification et suppression.

### Sauvegarde manuelle horodatée

Depuis le dossier du projet sur la VM Ubuntu, avec PostgreSQL démarré :

```sh
bash dev/postgres_backup.sh "backups/auditions-$(date -u +%Y-%m-%d_%H-%M-%SZ).dump"
```

La date et l’heure **UTC** sont calculées au moment de l’exécution, à la seconde près. Le suffixe `Z` indique UTC ; le nom suit par exemple la forme `auditions-2026-11-03_14-30-05Z.dump`. Deux lancements dans la même seconde peuvent produire le même nom : le script refuse alors d’écraser l’archive existante.

Cette commande crée une sauvegarde à la demande ; aucune sauvegarde n’est déclenchée automatiquement à l’arrêt de la VM ou au redémarrage de Docker. Le script crée le dossier `backups/` si nécessaire. Les archives sont privées et ignorées par Git ; conserver une copie importante hors de la VM, dans un emplacement protégé. Consulter le [guide PostgreSQL](docs/deployment/postgresql.md) pour les limites de la sauvegarde et la vérification d’une restauration.

## Frontend Angular : connexion depuis le navigateur

Le [guide frontend](docs/deployment/frontend.md) décrit le lancement, le tunnel SSH avec le port **4200**, les tests navigateur et les commandes npm. Cette première interface permet la connexion locale, l’appel protégé à `/api/message`, l’expiration et la déconnexion. La [gestion des types d’audition](docs/frontend/hearing-types.md) est disponible avec l’API raccordée à PostgreSQL.

Avec PostgreSQL déjà préparé :

```sh
docker compose -f compose.yaml -f compose.postgres.yaml -f compose.frontend.yaml up --build --wait --wait-timeout 240
```

Ouvrir ensuite http://127.0.0.1:4200 après ouverture du tunnel décrit dans le guide. Les tunnels 8080/9000 des sections précédentes restent utiles aux tests HTTP ; pour l’interface, ajouter la redirection 4200. Conserver `.env`, les comptes PostgreSQL et les volumes.

### Durée des jetons du simulateur

Dans le `.env` existant, définir `DEV_IDENTITY_TOKEN_TTL_SECONDS=1800` pour 30 minutes. La valeur doit être un entier de 1 à 86400 secondes ; vide ou absente, elle conserve le défaut de 300 secondes. Le simulateur utilise cette même durée pour `expires_in` et le claim JWT `exp` ; Angular la lit dans la réponse de connexion, sans configuration distincte.

Après modification, recréer le simulateur pour recharger son environnement :

```sh
docker compose -f compose.yaml -f compose.postgres.yaml -f compose.frontend.yaml up -d --build --wait --wait-timeout 240 identity
docker compose -f compose.yaml -f compose.postgres.yaml -f compose.frontend.yaml up -d --force-recreate --wait --wait-timeout 240 api
```

Cette commande avec `--build` récupère aussi le code du simulateur lors de la première mise à jour ; pour les changements suivants de durée uniquement, le rebuild est facultatif. Après récupération initiale de cette PR, reconstruire également le frontend avec la commande de lancement des quatre services ci-dessus pour retirer son ancienne limite de cinq minutes. Se déconnecter puis se reconnecter : les jetons déjà émis gardent leur date d’expiration ; un redémarrage du simulateur change aussi sa clé éphémère. Recréer l’API comme ci-dessus vide son cache JWKS afin qu’elle récupère la nouvelle clé ; les anciens jetons ne sont plus utilisables. Le `.env` n’est pas chargé par le script Python lancé directement : dans ce cas exporter la variable avant son lancement. Cette option concerne le simulateur local, pas la future politique Entra. Des durées courtes restent préférables pour tester l’expiration.

## Langues de l’interface

Le sélecteur de l’en-tête permet de choisir **Français**, **Deutsch** ou **Italiano** sans rechargement ni déconnexion. La préférence est mémorisée dans le navigateur ; les données saisies restent inchangées. Voir le [guide multilingue](docs/frontend/internationalization.md) pour le fonctionnement, les limites et les essais.

## Types d’audition dans Angular

Après connexion, ouvrir **Paramètres → Types d’audition** pour consulter, créer, modifier ou supprimer un type, avec pause de zéro autorisée. Le [guide de l’écran](docs/frontend/hearing-types.md) décrit les tests de validation et le conflit entre deux éditions. L’API doit être démarrée avec le profil PostgreSQL ; V3 accorde le droit SQL de suppression et V4 ajoute l’état actif au démarrage ; les types déjà enregistrés restent actifs. Aucune nouvelle variable n’est nécessaire.

La suppression d’un type demande une confirmation explicite et vérifie sa version pour refuser une modification concurrente. Elle est définitive : un revert de l’application ne restaure pas les lignes supprimées. Voir le [guide de l’écran](docs/frontend/hearing-types.md#supprimer-un-type). Reconstruire l’API pour appliquer V3, sans supprimer le volume.

## Session après rafraîchissement

Angular restaure la session valide dans le même onglet via `sessionStorage`, sans modifier l’expiration du jeton. Déconnexion, expiration ou401 API effacent cet état. Aucun mot de passe n’est conservé ; les jetons ne sont jamais placés dans `localStorage`. Seule la préférence de langue non sensible peut y être mémorisée. Si le navigateur bloque le stockage, la session reste utilisable en mémoire mais sera perdue au rafraîchissement. Voir le [guide frontend](docs/deployment/frontend.md#architecture-et-sécurité) pour les limites et le choix de stockage.

Les boutons du tableau sont plus compacts et séparés ; le tableau reste défilable sur petit écran. Aucun nouveau paramètre `.env` ; la migration V4 et le contrat de changement d’état sont décrits ci-dessous. Les mêmes commandes Compose reconstruisent le frontend après récupération de la branche à tester.

## Types actifs et inactifs

L’écran affiche les **Actifs** par défaut. Pour retrouver un type désactivé et le réactiver, sélectionner **Inactifs**, puis confirmer **Activer**. Chaque changement d’état conserve les paramètres et contrôle la version ; la ligne quitte la vue courante après succès. Consulter les [conséquences et essais](docs/frontend/hearing-types.md#filtrer-désactiver-et-réactiver) et le [contrat API](docs/api/hearing-types.md#activation-désactivation-et-filtrage).

La désactivation conserve le type et permettra de l’exclure des nouvelles auditions ; elle ne devra pas modifier les auditions existantes. La planification n’est pas encore implémentée. Reconstruire API et frontend pour appliquer V4 et l’interface, conserver le volume et le `.env`, et sauvegarder la base avant mise à jour. Une suppression reste distincte et définitive.

## Prochaine tranche : auditions à organiser

Le [cadrage révisé](docs/domain/next-slice-auditions.md) remplace la proposition de référentiel `heard_person` de la PR #32, non fusionnée. La tranche des lieux administrables est décrite ci-dessous ; la création d’auditions à organiser viendra ensuite, sans planification automatique immédiate.

La demande d’auditoire provient de la personne auditionnée : `FEMALE` impose des femmes pour tous les intervenants présents, défenseur compris ; `MALE` impose des hommes ; `UNSPECIFIED` n’impose aucune contrainte de genre. Elle prime sur les préférences et sera contrôlée par le backend avant proposition et confirmation. Ces contrôles futurs ne sont pas encore livrés.

Cette révision ne modifie ni le code, ni `.env`, ni la base : aucune reconstruction Docker n’est nécessaire pour lire le nouveau cadrage. Si l’ancienne branche de la PR #32 a appliqué une migration V5 sur ta VM, conserver la base et l’historique Flyway et examiner cette situation avant une prochaine migration ; ne pas supprimer de volume ni forcer une réparation automatique.

## Lieux d’audition

Le sous-menu **Paramètres → Lieu d’audition** permet de consulter, créer, modifier, désactiver et réactiver des lieux d’organisation des auditions avec **le libellé uniquement**, conformément au choix retenu. Aucune adresse, géocodage ou réservation n’est ajouté ; les changements d’état sont datés. L’identifiant stable et la version protègent les modifications concurrentes ; les libellés ne sont pas traduits automatiquement et ne sont pas uniques.

La migration V5 crée le référentiel, avec droits `hearing-venues.read` et `hearing-venues.write` distincts. Après sauvegarde, reconstruire API, identité et frontend puis se reconnecter pour recevoir les nouveaux droits, sans supprimer les volumes ni modifier `.env`. Voir le [guide frontend](docs/frontend/hearing-venues.md) et le [contrat API](docs/api/hearing-venues.md).

L’ancienne PR #32 de personnes autonomes n’a pas été déployée sur la VM, selon la confirmation du 30 novembre 2026. La migration des lieux part de V4 ; toute autre base ayant exécuté l’ancienne V5 exige un diagnostic préalable, sans réparation ou suppression automatique.


V6 ajoute les lieux initiaux **Altstätten, Basel, Bern, Boudry, Chiasso, Wabern et Zürich**. Elle complète les libellés manquants sans modifier les lieux déjà présents à l’identique ; V5 reste inchangée pour les installations ayant déjà testé cette PR. Les lieux de résidence des interprètes seront traités séparément plus tard pour le calcul des trajets.


La suppression des lieux est désormais interdite. V8 révoque DELETE et ajoute une chronologie de désactivation/réactivation à dates choisies, protégée par la version du lieu et le droit `hearing-venues.write`. La date est inclusive (jour courant Europe/Zurich) ; les changements futurs sont conservés et l’état évolue sans cron. Les références et les données restent enregistrées ; aucune audition n’est déplacée ou annulée automatiquement. Les lieux supprimés avec une ancienne version ne sont pas recréés. Consulter le [parcours daté](docs/frontend/hearing-venues.md#désactiver-ou-réactiver-à-une-date). Sauvegarder puis reconstruire API et frontend ; aucun nouveau paramètre `.env`.


Le menu central **Paramètres** regroupe **Types d’audition**, **Lieu d’audition** et **Langues**, avec traductions françaises, allemandes et italiennes. Les sous-menus suivent les droits de consultation ; les commandes de langue et de déconnexion restent à droite. Voir la [navigation des paramètres](docs/frontend/hearing-venues.md#navigation-des-paramètres).


Après fusion des lieux (PR #33), la suite est découpée en trois petites PR : **contrat des auditions**, **backend PostgreSQL/JWT**, puis **interface Angular FR/DE/IT**. Le [contrat proposé](docs/api/hearings.md) distingue les attributs validés des choix techniques et métier encore ouverts. Le backend et le formulaire ne sont pas encore implémentés ; aucune reconstruction Docker ni modification de `.env` n’est nécessaire pour cette étape documentaire.


Précisions du 1er décembre 2026 dans le [contrat proposé des auditions](docs/api/hearings.md) : le numéro personnel est le numéro de dossier d’un autre système, alphanumérique et limité à 10 caractères ; la langue de la personne proviendra d’un référentiel backend ajustable avec libellés FR/DE/IT. La liste initiale nettoyée comporte 86 entrées. La désactivation/réactivation datée des lieux est livrée par la PR #35 ; la livraison de l’écran Langues réintègre aussi le backend de la PR #36 qui manquait sur master.


## Référentiel des langues

Le sous-menu **Paramètres → Langues** (Sprachen / Lingue) permet de consulter les 86 entrées initiales et leurs libellés traduits. Avec languages.write, les formulaires en modale permettent de créer et modifier une entrée ; languages.read suffit à la consultation. Aucun bouton de suppression n’est ajouté.

La livraison réintègre sur master le backend qui avait été fusionné dans l’ancienne branche de la PR #35 par la PR #36. V9 reste identique : elle s’applique si nécessaire sans réinitialiser les langues déjà présentes. Les corrections documentaires du numéro de dossier et les autres fichiers de master sont conservés.

Après sauvegarde, reconstruire **API, simulateur et frontend** avec les fichiers Compose habituels, puis **se déconnecter et se reconnecter** pour recevoir les droits des langues. Aucun nouveau paramètre .env. Voir le [guide de l’écran](docs/frontend/languages.md), le [contrat API](docs/api/languages.md) et les [données initiales](docs/data/languages-initial.csv).


### Évolution du référentiel linguistique

Le référentiel est désormais partagé entre les futures auditions et compétences des interprètes : langue de base, région facultative et variante possédant son UUID propre. Les 86 identifiants existants et les données personnalisées sont conservés par V10 ; voir le [modèle](docs/domain/language-variants.md) et le [contrat API](docs/api/languages.md).

Une variante n’est sélectionnable que si elle et sa langue de base sont actives. **Paramètres → Langues** propose trois onglets : associations langue–région, langues et régions. Une association se crée en choisissant une langue existante et une région facultative ; son libellé est composé automatiquement dans chaque langue d’interface. Aucun code, indicatif ou libellé libre n’est saisi dans ce formulaire. Les associations et langues affichent les actifs par défaut ; les filtres permettent de retrouver les inactifs pour les réactiver. Voir le [guide de gestion](docs/frontend/languages.md).

La révision de la PR #40 exige de reconstruire API et frontend ensemble : son POST d’association reçoit les références uniquement, et l’édition libre des libellés d’association est retirée. Aucune migration V1–V10 n’est modifiée ni ajoutée pour cette simplification ; les données historiques restent conservées.

Avant d’appliquer V10, effectuer la sauvegarde PostgreSQL décrite ci-dessus. Après renommage de la table, revenir à une ancienne API nécessite de restaurer une sauvegarde cohérente ; revenir seulement à l’ancienne image ne suffit pas. Conserver les volumes et `.env`.
