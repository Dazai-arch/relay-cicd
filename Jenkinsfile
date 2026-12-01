pipeline {
  agent any

  environment {
    IMAGE_NAME = 'relay-cicd'
    IMAGE_TAG  = "${env.BUILD_NUMBER}"
    KUBECONFIG = '/var/jenkins_home/.kube/config'   // kubeconfig for the kind cluster
    KIND_CLUSTER = 'relay'
    // Optional registry push: create a Jenkins credential and set REGISTRY below
    REGISTRY   = ''
  }

  options {
    timestamps()
    timeout(time: 20, unit: 'MINUTES')
    buildDiscarder(logRotator(numToKeepStr: '10'))
  }

  triggers { pollSCM('H/2 * * * *') }

  stages {
    stage('Checkout') {
      steps { checkout scm }
    }

    stage('Build') {
      steps {
        sh 'npm ci'
        sh 'npm run lint'
      }
    }

    stage('Test') {
      steps { sh 'npm test' }
    }

    stage('Package') {
      steps {
        script {
          env.GIT_SHORT = sh(script: 'git rev-parse --short HEAD', returnStdout: true).trim()
          env.BUILT_AT  = sh(script: 'date -u +%Y-%m-%dT%H:%M:%SZ', returnStdout: true).trim()
        }
        sh """
          docker build \
            --build-arg APP_VERSION=1.0.${BUILD_NUMBER} \
            --build-arg BUILD_NUMBER=${BUILD_NUMBER} \
            --build-arg GIT_COMMIT=${GIT_SHORT} \
            --build-arg GIT_BRANCH=${env.BRANCH_NAME ?: 'main'} \
            --build-arg PIPELINE=Jenkins \
            --build-arg BUILT_AT=${BUILT_AT} \
            -t ${IMAGE_NAME}:${IMAGE_TAG} -t ${IMAGE_NAME}:latest .
        """
      }
    }

    stage('Load Image into kind') {
      steps { sh 'kind load docker-image ${IMAGE_NAME}:${IMAGE_TAG} --name ${KIND_CLUSTER}' }
    }

    stage('Deploy to Staging') {
      steps { sh 'bash ./scripts/k8s-deploy.sh staging ${IMAGE_NAME}:${IMAGE_TAG}' }
    }

    stage('Approve Production') {
      steps { input message: 'Staging is healthy. Deploy to production?', ok: 'Deploy' }
    }

    stage('Deploy to Production') {
      steps { sh 'bash ./scripts/k8s-deploy.sh production ${IMAGE_NAME}:${IMAGE_TAG}' }
    }
  }

  post {
    success { echo "Staging: http://localhost:8081  Production: http://localhost:8082" }
    failure { echo 'Pipeline failed. Check the stage logs above.' }
    always  { sh 'docker image prune -f || true' }
  }
}
