# Assistant de préparation des offres

La préparation est accessible à une entreprise depuis un dossier suivi. Une salle correspond à une référence et à un lot officiel. Le lot est obligatoire si l’allotissement est établi. La salle conserve les exigences publiées et leurs références. Les décisions de Match et le parcours d’inscription continuent d’utiliser leurs mécanismes existants.

Le schéma `bidprep` sépare le coffre, ses versions, les salles, les lignes du bordereau, les devis, les brouillons, les approbations, les notifications et les audits. Les liens entre objets portent la clé de l’entreprise. Le service dérive cette clé de la session, applique les contraintes de propriété dans la base et utilise un rôle serveur.

Les routes `/api/preparation` couvrent la disponibilité, le coffre, les fournisseurs et les salles. Les commandes sensibles utilisent des approbations enregistrées. Modifier une salle après approbation invalide la décision de préparation. Le journal conserve les identifiants et états nécessaires au suivi.

L’interface transmet au Concierge une référence, jamais un dossier brut. Le service de préparation traite les données extraites comme des données non fiables. Les calculs, transitions et exports sont déterministes. L’entreprise conserve la responsabilité de vérifier, signer et déposer le dossier.

## Mise en service

1. Exécuter `02-backend/migrations/029_bid_preparation.sql` dans une transaction sur PostgreSQL 15 ou supérieur avec `pgcrypto`. Le rôle de l’API doit avoir les droits requis sur le schéma et ses séquences. Préférer un rôle sans `BYPASSRLS`. Toutes les requêtes du service imposent également leur propre filtre d’entreprise.
2. Générer une clé hors du dépôt et définir `SOU9NA_BIDPREP_ENCRYPTION_KEY` (32 caractères au minimum). Conserver la clé dans le gestionnaire de secrets et prévoir sa sauvegarde avant tout déploiement. Une rotation nécessite de rechiffrer les versions existantes.
3. Définir `SOU9NA_BIDPREP_CLAMDSCAN` avec le chemin absolu du scanner ClamAV. En local sous Windows, `SOU9NA_BIDPREP_MPCMDRUN` accepte le chemin absolu de l’exécutable Microsoft Defender. ClamAV est prioritaire lorsque configuré. Microsoft Defender doit confirmer en anglais l’absence de menace pour le fichier analysé. Un résultat inconnu ou un scanner absent, indisponible ou en erreur laisse le fichier en quarantaine. Un nouvel envoi produit une nouvelle version contrôlée.
4. Activer `SOU9NA_BIDPREP=1` dans l’API et le worker. `SOU9NA_BIDPREP_PLANS` est une liste séparée par des virgules. Vide, elle autorise tous les plans pour les comptes actifs.
5. Configurer les modèles de Canaux puis activer, au besoin, `SOU9NA_BIDPREP_RFQ_EMAIL`, `SOU9NA_BIDPREP_ALERTS_EMAIL` ou `SOU9NA_BIDPREP_ALERTS_WHATSAPP` avec `MCP_CANAUX_URL` et `MCP_AUTH_TOKEN`. Les alertes externes nécessitent une URL HTTPS de Sou9na et les consentements enregistrés. Les modèles WhatsApp doivent être effectivement approuvés chez Meta avant activation.

Variables de limites avec leurs valeurs par défaut

Définir `SOU9NA_BIDPREP_CHANNEL_KEY` (32 caractères au minimum) dans l’API, le worker et Canaux uniquement. Cette clé distincte signe le contenu et le destinataire pour une durée de 60 secondes.

| Variable | Valeur |
| --- | --- |
| `SOU9NA_BIDPREP_STORAGE_MIB` | 100 Mio par entreprise |
| `SOU9NA_BIDPREP_PACK_MIB` | 40 Mio de pièces par export |
| `SOU9NA_BIDPREP_RFQS_PER_DAY` | 30 |
| `SOU9NA_BIDPREP_EXPORTS_PER_DAY` | 30 |
| `SOU9NA_BIDPREP_WRITES_PER_MINUTE` | 45 |
| `SOU9NA_BIDPREP_EXPIRY_DAYS` | 30 jours pour l’état du coffre |
| `SOU9NA_BIDPREP_RETENTION_DAYS` | 0, purge automatique désactivée |

## API et exploitabilité

| Périmètre | Routes sous `/api/preparation` |
| --- | --- |
| Accès | `GET /capabilities` |
| Coffre | `GET/POST /vault`, historique, téléchargement par version et suppression |
| Salles | `POST /rooms`, lecture, édition d’item, revue du périmètre, approbation et export |
| Brouillons | Création, comparaison, approbation, DOCX et PDF |
| Fournisseurs | Liste, création, import CSV, désinscription, suppression |
| Demandes de prix | Création par salle, lecture, approbation, envoi par destinataire et export |
| Devis | Saisie, confirmation par ligne et reprise explicite d’un coût vérifié en MAD |
| Chiffrage | Lignes, TVA, hypothèses et export Excel/PDF |
| Rappels | Liste, lecture et préférences |

Le worker quotidien utilise le fuseau Africa/Casablanca. L’expiration est inclusive à sa date. Une validité inconnue bloque la préparation jusqu’à clarification. La date d’ouverture est renseignée par l’entreprise avec la référence de sa pièce officielle. Les envois ont une réservation persistante par destinataire ou par canal et jour. Tracer `rfq_recipients`, `notification_deliveries` et `audit_events` avec le rôle d’exploitation. Un état `dispatching` durable ou `ambiguous` demande une vérification auprès du fournisseur de messagerie avant toute reprise manuelle.

La suppression du coffre enlève les versions et remet la préparation liée en brouillon. La rétention automatique, si activée, ne purge que les versions remplacées et inutilisées. Les sauvegardes, journaux et fournisseurs de messagerie ont leurs politiques propres. Faire valider la durée et les procédures d’accès, rectification et effacement avant lancement. La migration descendante détruit les données du schéma de préparation et doit être précédée d’une sauvegarde.

Appliquer aussi `030_bidprep_private_objects.sql`. Définir `SOU9NA_BIDPREP_OBJECT_ROOT` vers un répertoire privé persistant hors de toute racine statique, accessible uniquement au compte de service et aux administrateurs autorisés. Le serveur chiffre les fichiers avant l’écriture. Les anciennes versions en base restent lisibles. Servir l’API et l’interface sur la même origine. Le lien contient un fragment sensible valant 90 secondes, envoyé par l’interface dans un en-tête et validé avec la session, l’entreprise et la version. Une version supprimée ou en quarantaine ne peut pas être servie. Sauvegarder le répertoire avec sa clé et la base. La file `bidprep.object_cleanup` permet de reprendre les suppressions d’objets. Un échec de transaction à l’issue incertaine peut nécessiter une réconciliation d’objets par l’exploitant.

L’import du BPDE accepte les lignes Excel explicitement revues par l’utilisateur. Les devis Excel et les tableaux PDF textuels reconnus affichent des suggestions à reporter. Les devis scannés ou à structure non reconnue passent par la saisie manuelle.

Dans **Documents**, sélectionner une pièce de la checklist et un modèle officiel conservé dans le ZIP DCE. Le préremplissage utilise les champs reconnus d’un acte d’engagement ou d’une déclaration sur l’honneur DOCX pour une société qui soumissionne seule. Il conserve les autres rubriques, enregistre la provenance et le hash du modèle, et laisse la signature, la forme juridique et les champs impliquant une déclaration au soumissionnaire. Les autres formats, les modèles indisponibles ou à contenu actif, et les groupements suivent la procédure manuelle.

Le Concierge fournit un lien vers la salle et le décompte de ses blocages, via un chemin déterministe sans traitement LLM ou action d’envoi.

## Tests locaux

Utiliser un PostgreSQL jetable nommé `bidprep_test` et définir `SOU9NA_BIDPREP_TEST_DSN`. Le test crée ses fixtures avec une transaction annulée, simule le scanner et le canal, et ne charge aucun dossier réel. Pour les tests hors connexion, laisser cette variable absente.

Le test navigateur `frontend/tests/bid-preparation-smoke.cjs` utilise Chromium de Playwright et des réponses synthétiques. Définir `SOU9NA_QA_PLAYWRIGHT` au chemin de son module, éventuellement `SOU9NA_BIDPREP_TEST_URL` à l’URL de prévisualisation, et `SOU9NA_BIDPREP_QA_DIR` au répertoire des captures.

Faire valider par un expert les pièces, la qualification des enveloppes et le régime de traitement des données avant une ouverture client. [Conditions de traitement publiées par la CNDP](https://www.cndp.ma/conditions/)
