package br.com.system.exception;

import java.util.Date;

public record ExceptionResponse(Date timestamp, int status, String code, String message, String details) {
    public ExceptionResponse(Date timestamp, int status, String message, String details) {
        this(timestamp, status, null, message, details);
    }
}
