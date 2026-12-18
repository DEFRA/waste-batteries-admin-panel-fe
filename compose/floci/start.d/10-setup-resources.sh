#!/bin/bash
set -e

# Where the CDP uploader delivers clean files
aws s3 mb s3://waste-batteries-admin-panel-uploads

# What the CDP uploader itself needs, from compose/ in DEFRA/cdp-uploader
aws s3 mb s3://cdp-uploader-quarantine
aws sqs create-queue --queue-name cdp-clamav-results
aws sqs create-queue --queue-name cdp-uploader-scan-results-callback.fifo --attributes FifoQueue=true,ContentBasedDeduplication=true
aws sqs create-queue --queue-name cdp-uploader-download-requests
aws dynamodb create-table --table-name cdp-uploader-session --attribute-definitions AttributeName=id,AttributeType=S --key-schema AttributeName=id,KeyType=HASH --billing-mode PAY_PER_REQUEST

# Its mock virus scanner listens for new files in quarantine
aws sqs create-queue --queue-name mock-clamav
aws s3api put-bucket-notification-configuration --bucket cdp-uploader-quarantine --notification-configuration '{"QueueConfigurations":[{"QueueArn":"arn:aws:sqs:eu-west-2:000000000000:mock-clamav","Events":["s3:ObjectCreated:*"]}]}'
