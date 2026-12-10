// ============================================================================
// Pipeline de despliegue EduGane LMS
// Credenciales requeridas en Jenkins (Manage Jenkins -> Credentials, tipo Secret file):
//   1. edugane-server-env  -> contenido del archivo server/.env
//   2. edugane-client-env  -> contenido del archivo client/.env
// ============================================================================

pipeline {
    agent any

    options {
        disableConcurrentBuilds()
        timestamps()
    }

    environment {
        COMPOSE_PROJECT_NAME = 'edugane'
    }

    stages {
        stage('Verificar Red Docker') {
            steps {
                sh 'docker network inspect red-gane-int >/dev/null 2>&1 || docker network create red-gane-int'
            }
        }

        stage('Preparar Entorno Seguro') {
            steps {
                withCredentials([
                    file(credentialsId: 'edugane-server-env', variable: 'SERVER_ENV_FILE'),
                    file(credentialsId: 'edugane-client-env', variable: 'CLIENT_ENV_FILE')
                ]) {
                    sh '''
                        set +x
                        umask 077
                        tr -d '\\r' < "$SERVER_ENV_FILE" > server/.env
                        tr -d '\\r' < "$CLIENT_ENV_FILE" > client/.env
                        chmod 600 server/.env client/.env
                    '''
                }
            }
        }

        stage('Construir Imágenes Docker') {
            steps {
                sh 'docker compose --env-file client/.env build --pull'
            }
        }

        stage('Desplegar Contenedores') {
            steps {
                sh 'docker compose --env-file client/.env up -d --remove-orphans'
            }
        }

        stage('Verificar Salud del Servicio') {
            steps {
                sh '''
                    set +x
                    CLIENT_PORT=$(grep -E '^CLIENT_PORT=' client/.env | tail -n1 | cut -d'=' -f2- | tr -d '[:space:]')
                    CLIENT_PORT=${CLIENT_PORT:-8085}
                    for i in $(seq 1 20); do
                        if curl -fsS "http://127.0.0.1:${CLIENT_PORT}/api/health" >/dev/null; then
                            echo "EduGane desplegado y saludable en puerto ${CLIENT_PORT}"
                            exit 0
                        fi
                        sleep 3
                    done
                    echo "Error: el servicio no respondió a tiempo"
                    docker compose --env-file client/.env logs --tail=50
                    exit 1
                '''
            }
        }
    }

    post {
        always {
            sh 'rm -f server/.env client/.env'
        }
        success {
            echo 'Pipeline EduGane completado exitosamente.'
        }
        failure {
            echo 'Pipeline EduGane falló. Revisa los logs anteriores.'
        }
    }
}
