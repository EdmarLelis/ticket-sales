import { BadRequestException, Injectable, StandardSchemaValidationPipe } from '@nestjs/common';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { ValidationError, ValidationIssue } from './validation-error.schema';

function toPathKey(segment: PropertyKey | StandardSchemaV1.PathSegment): string {
  return String(typeof segment === 'object' ? segment.key : segment);
}

function toValidationIssue(issue: StandardSchemaV1.Issue): ValidationIssue {
  return {
    path: (issue.path ?? []).map(toPathKey).join('.'),
    message: issue.message,
  };
}

function toValidationException(issues: readonly StandardSchemaV1.Issue[]): BadRequestException {
  const validationError: ValidationError = {
    message: 'Validation failed',
    issues: issues.map(toValidationIssue),
  };

  return new BadRequestException(validationError);
}

@Injectable()
export class SchemaValidationPipe extends StandardSchemaValidationPipe {
  constructor() {
    super({ exceptionFactory: toValidationException });
  }
}
