#!/usr/bin/env bash
# LiveQuiz — WebSocket infrastructure setup
# Run from the repo root: bash scripts/setup-websocket.sh
#
# Prerequisites:
#   - AWS CLI v2 installed and configured (aws configure)
#   - Node.js 18+ and npm installed
#   - Python 3 (for creating the Lambda zip on Windows — no 'zip' command needed)
#
# What this creates:
#   - IAM role for both Lambda functions
#   - Lambda: livequiz-ws   (WebSocket connection manager)
#   - Lambda: livequiz-stream (DynamoDB Streams broadcaster)
#   - API Gateway WebSocket API (routes: $connect, $disconnect, $default, subscribe)
#   - DynamoDB Streams enabled on the LiveQuiz table
#   - Lambda event source mapping: Stream → livequiz-stream Lambda
#
# Output: prints NEXT_PUBLIC_WS_URL — add it to Vercel environment variables.

set -euo pipefail

REGION="${AWS_REGION:-us-east-1}"
TABLE="${DYNAMODB_TABLE:-LiveQuiz}"
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
WS_LAMBDA="livequiz-ws"
STREAM_LAMBDA="livequiz-stream"
API_NAME="livequiz-ws-api"
ROLE_NAME="livequiz-lambda-role"
STAGE="prod"

echo "================================================"
echo "LiveQuiz WebSocket Setup"
echo "Region:  $REGION"
echo "Table:   $TABLE"
echo "Account: $ACCOUNT_ID"
echo "================================================"
echo ""

# ── 1. IAM Role ───────────────────────────────────────────────────────────────

echo "[1/6] Creating IAM role..."

TRUST_POLICY=$(cat <<'JSON'
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": { "Service": "lambda.amazonaws.com" },
    "Action": "sts:AssumeRole"
  }]
}
JSON
)

ROLE_ARN=$(
  aws iam create-role \
    --role-name "$ROLE_NAME" \
    --assume-role-policy-document "$TRUST_POLICY" \
    --query Role.Arn --output text 2>/dev/null \
  || aws iam get-role --role-name "$ROLE_NAME" --query Role.Arn --output text
)

aws iam attach-role-policy --role-name "$ROLE_NAME" \
  --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole 2>/dev/null || true

aws iam attach-role-policy --role-name "$ROLE_NAME" \
  --policy-arn arn:aws:iam::aws:policy/AmazonDynamoDBFullAccess 2>/dev/null || true

APIGW_POLICY=$(cat <<JSON
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": ["execute-api:ManageConnections"],
    "Resource": "arn:aws:execute-api:${REGION}:${ACCOUNT_ID}:*/*/@connections/*"
  }]
}
JSON
)

aws iam put-role-policy --role-name "$ROLE_NAME" \
  --policy-name "livequiz-apigw-management" \
  --policy-document "$APIGW_POLICY"

echo "    Role ARN: $ROLE_ARN"
echo "    Waiting 12s for IAM propagation..."
sleep 12

# ── 2. Package Lambda ─────────────────────────────────────────────────────────

echo "[2/6] Packaging Lambda..."
LAMBDA_DIR="$(cd "$(dirname "$0")/../lambda" && pwd)"
ZIP_POSIX="$LAMBDA_DIR/livequiz-lambda.zip"
ZIP_WIN="$(cygpath -w "$ZIP_POSIX")"   # Windows path for AWS CLI fileb://

cd "$LAMBDA_DIR"
npm install --omit=dev --silent

# Use Python to create the zip — no 'zip' binary needed (works on Windows)
python3 - "$LAMBDA_DIR" "$ZIP_POSIX" <<'PYEOF'
import sys, os, zipfile

lambda_dir = sys.argv[1]
output     = sys.argv[2]

if os.path.exists(output):
    os.remove(output)

with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as zf:
    for fname in ("ws.mjs", "stream.mjs", "package.json"):
        fpath = os.path.join(lambda_dir, fname)
        if os.path.exists(fpath):
            zf.write(fpath, fname)
    nm_dir = os.path.join(lambda_dir, "node_modules")
    for root, _dirs, files in os.walk(nm_dir):
        for f in files:
            fp      = os.path.join(root, f)
            arcname = os.path.relpath(fp, lambda_dir).replace("\\", "/")
            zf.write(fp, arcname)

print(f"    ZIP created ({os.path.getsize(output) // 1024} KB)")
PYEOF

cd -

# ── 3. Lambda Functions ───────────────────────────────────────────────────────

echo "[3/6] Creating Lambda functions..."

ENV_VARS="Variables={DYNAMODB_TABLE=$TABLE}"

deploy_lambda() {
  local name=$1
  local handler=$2
  aws lambda create-function \
    --function-name "$name" \
    --runtime nodejs18.x \
    --role "$ROLE_ARN" \
    --handler "$handler" \
    --zip-file fileb://$ZIP_WIN \
    --environment "$ENV_VARS" \
    --timeout 30 \
    --region "$REGION" \
    --query FunctionArn --output text 2>/dev/null \
  || {
    aws lambda update-function-code \
      --function-name "$name" \
      --zip-file fileb://$ZIP_WIN \
      --region "$REGION" > /dev/null
    aws lambda update-function-configuration \
      --function-name "$name" \
      --handler "$handler" \
      --environment "$ENV_VARS" \
      --region "$REGION" > /dev/null
    aws lambda get-function \
      --function-name "$name" \
      --region "$REGION" \
      --query Configuration.FunctionArn --output text
  }
}

WS_LAMBDA_ARN=$(deploy_lambda "$WS_LAMBDA" "ws.handler")
STREAM_LAMBDA_ARN=$(deploy_lambda "$STREAM_LAMBDA" "stream.handler")
echo "    ws Lambda:     $WS_LAMBDA_ARN"
echo "    stream Lambda: $STREAM_LAMBDA_ARN"

# ── 4. API Gateway WebSocket ──────────────────────────────────────────────────

echo "[4/6] Creating API Gateway WebSocket..."

API_ID=$(
  aws apigatewayv2 create-api \
    --name "$API_NAME" \
    --protocol-type WEBSOCKET \
    --route-selection-expression '$request.body.action' \
    --query ApiId --output text --region "$REGION" 2>/dev/null \
  || aws apigatewayv2 get-apis --region "$REGION" \
      --query "Items[?Name=='${API_NAME}'].ApiId | [0]" --output text
)

INTEGRATION_URI="arn:aws:apigateway:${REGION}:lambda:path/2015-03-31/functions/${WS_LAMBDA_ARN}/invocations"

INTEGRATION_ID=$(
  aws apigatewayv2 create-integration \
    --api-id "$API_ID" \
    --integration-type AWS_PROXY \
    --integration-uri "$INTEGRATION_URI" \
    --query IntegrationId --output text --region "$REGION" 2>/dev/null \
  || aws apigatewayv2 get-integrations \
      --api-id "$API_ID" --region "$REGION" \
      --query "Items[0].IntegrationId" --output text
)

# Allow API Gateway to invoke the ws Lambda
aws lambda add-permission \
  --function-name "$WS_LAMBDA" \
  --statement-id "apigw-${API_ID}" \
  --action lambda:InvokeFunction \
  --principal apigateway.amazonaws.com \
  --source-arn "arn:aws:execute-api:${REGION}:${ACCOUNT_ID}:${API_ID}/*" \
  --region "$REGION" 2>/dev/null || true

# Create routes
for ROUTE in "\$connect" "\$disconnect" "\$default" "subscribe"; do
  aws apigatewayv2 create-route \
    --api-id "$API_ID" \
    --route-key "$ROUTE" \
    --target "integrations/${INTEGRATION_ID}" \
    --region "$REGION" 2>/dev/null || true
done

# Create stage with auto-deploy
aws apigatewayv2 create-stage \
  --api-id "$API_ID" \
  --stage-name "$STAGE" \
  --auto-deploy \
  --region "$REGION" 2>/dev/null || true

WS_URL="wss://${API_ID}.execute-api.${REGION}.amazonaws.com/${STAGE}"
echo "    API ID: $API_ID"
echo "    WebSocket URL: $WS_URL"

# ── 5. DynamoDB Streams ───────────────────────────────────────────────────────

echo "[5/6] Enabling DynamoDB Streams on $TABLE..."

STREAM_ARN=$(
  aws dynamodb update-table \
    --table-name "$TABLE" \
    --stream-specification "StreamEnabled=true,StreamViewType=NEW_IMAGE" \
    --region "$REGION" \
    --query 'TableDescription.LatestStreamArn' --output text 2>/dev/null \
  || aws dynamodb describe-table \
      --table-name "$TABLE" \
      --region "$REGION" \
      --query 'Table.LatestStreamArn' --output text
)

echo "    Stream ARN: $STREAM_ARN"

# ── 6. Event Source Mapping ───────────────────────────────────────────────────

echo "[6/6] Connecting Stream → Lambda..."

aws lambda create-event-source-mapping \
  --function-name "$STREAM_LAMBDA" \
  --event-source-arn "$STREAM_ARN" \
  --starting-position LATEST \
  --batch-size 10 \
  --bisect-batch-on-function-error \
  --region "$REGION" 2>/dev/null || echo "    (mapping already exists)"

# ── Done ──────────────────────────────────────────────────────────────────────

echo ""
echo "================================================"
echo "Setup complete!"
echo ""
echo "Add this environment variable to Vercel:"
echo ""
echo "  NEXT_PUBLIC_WS_URL=$WS_URL"
echo ""
echo "Then redeploy:"
echo "  vercel --prod"
echo "================================================"
