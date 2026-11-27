# Solution Open Source de Relevé de Données Process

Application web modulaire permettant de configurer des variables d'automates (Modbus TCP), de les collecter périodiquement sans redémarrage, de les visualiser en temps réel et d'exporter l'historique au format CSV.

## Architecture
- **Frontend** : HTML5, CSS3 (Bootstrap 5), JavaScript, Chart.js, servi par **Nginx**.
- **Backend** : Node.js, Express.js, `node-cron`, `modbus-serial`, `mysql2`.
- **Base de données** : MariaDB (`variables` et `measurements`).
- **Déploiement** : Docker & Docker Compose sur réseau local.

## Démarrage rapide
1. Ajuster les variables d'environnement si besoin. La simulation est activée par défaut ; définir `MODBUS_SIMULATE=false` pour collecter depuis un automate Modbus TCP.
2. Lancer la stack Docker :
   ```bash
   docker compose up -d --build
   ```
3. Accéder à l'interface :
   - Depuis le PC hôte : `http://localhost:8080`
   - Depuis un autre poste du réseau local : `http://<IP_LOCALE_SERVEUR>:8080`

## Collecte Modbus
- Configurez l'adresse IP, le port TCP, l'ID d'unité et le registre de l'automate dans l'interface, puis utilisez **Tester la lecture** avant d'enregistrer.
- Les mesures des variables actives sont collectées automatiquement selon leur période et consultables dans l'historique.
- L'API `POST /api/modbus/read` permet de tester une lecture ponctuelle. Exemple de corps JSON :
  ```json
  {
    "plc_ip": "192.168.1.50",
    "plc_port": 502,
    "unit_id": 1,
    "register_type": "holding",
    "register_address": 0,
    "scale_factor": 0.1
  }
  ```

## Configuration réseau local
1. Récupérer l'adresse IP locale de la machine hébergeant Docker (`ipconfig` sous Windows ou `ip a` sous Linux/WSL).
2. S'assurer que le pare-feu autorise les connexions entrantes sur le port TCP `8080`.
3. Ouvrir `http://<IP_LOCALE_SERVEUR>:8080` depuis le navigateur du poste client.

## Workflow Git recommandé
- `main` : branche stable pour les démonstrations et livrables finaux.
- `develop` : branche d'intégration.
- `feat/<nom-fonctionnalite>` : branches de développement fusionnées via Pull Request après revue par le binôme.
