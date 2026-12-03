package br.com.system.services;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.connection.Message;
import org.springframework.data.redis.connection.MessageListener;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArraySet;
import java.util.logging.Level;
import java.util.logging.Logger;

@Service
public class NotificationStreamService implements MessageListener {
    public static final String CHANNEL = "estocai:stock-notifications";

    private static final Logger LOGGER = Logger.getLogger(NotificationStreamService.class.getName());

    private final ConcurrentHashMap<Long, Set<SseEmitter>> emittersByMembership = new ConcurrentHashMap<>();
    private final long streamTimeoutMillis;
    private final StringRedisTemplate redisTemplate;

    public NotificationStreamService(
            @Value("${app.notifications.stream-timeout-ms:1800000}") long streamTimeoutMillis,
            StringRedisTemplate redisTemplate) {
        this.streamTimeoutMillis = streamTimeoutMillis;
        this.redisTemplate = redisTemplate;
    }

    public SseEmitter subscribe(Long membershipId) {
        SseEmitter emitter = new SseEmitter(streamTimeoutMillis);
        emittersByMembership.computeIfAbsent(membershipId, ignored -> new CopyOnWriteArraySet<>()).add(emitter);
        emitter.onCompletion(() -> remove(membershipId, emitter));
        emitter.onTimeout(() -> remove(membershipId, emitter));
        emitter.onError(error -> remove(membershipId, emitter));
        try {
            emitter.send(SseEmitter.event().name("connected").data("connected"));
        } catch (IOException exception) {
            remove(membershipId, emitter);
            emitter.completeWithError(exception);
        }
        return emitter;
    }

    public void publishAfterCommit(List<Long> membershipIds, Long notificationId) {
        List<Long> recipients = List.copyOf(membershipIds);
        Runnable publish = () -> recipients.forEach(membershipId -> publish(membershipId, notificationId));
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    publish.run();
                }
            });
        } else {
            publish.run();
        }
    }

    @Scheduled(fixedRate = 25_000)
    public void sendKeepAlive() {
        emittersByMembership.forEach((membershipId, emitters) -> emitters.forEach(emitter -> {
            try {
                emitter.send(SseEmitter.event().comment("keep-alive"));
            } catch (IOException | IllegalStateException exception) {
                remove(membershipId, emitter);
                emitter.completeWithError(exception);
            }
        }));
    }

    @Override
    public void onMessage(Message message, byte[] pattern) {
        String[] signal = new String(message.getBody(), java.nio.charset.StandardCharsets.UTF_8).split(":", -1);
        if (signal.length != 2) {
            LOGGER.warning("Ignoring malformed notification event from Redis.");
            return;
        }
        try {
            send(Long.parseLong(signal[0]), Long.parseLong(signal[1]));
        } catch (NumberFormatException exception) {
            LOGGER.log(Level.WARNING, "Ignoring notification event with invalid identifiers.", exception);
        }
    }

    private void publish(Long membershipId, Long notificationId) {
        String signal = membershipId + ":" + notificationId;
        try {
            redisTemplate.convertAndSend(CHANNEL, signal);
        } catch (DataAccessException exception) {
            LOGGER.log(Level.WARNING, "Unable to publish notification through Redis; using local streams only.", exception);
            send(membershipId, notificationId);
        }
    }

    private void send(Long membershipId, Long notificationId) {
        Set<SseEmitter> emitters = emittersByMembership.get(membershipId);
        if (emitters == null) return;

        for (SseEmitter emitter : emitters) {
            try {
                emitter.send(SseEmitter.event()
                        .name("notification")
                        .id(notificationId.toString())
                        .data(notificationId.toString()));
            } catch (IOException | IllegalStateException exception) {
                remove(membershipId, emitter);
                emitter.completeWithError(exception);
            }
        }
    }

    private void remove(Long membershipId, SseEmitter emitter) {
        emittersByMembership.computeIfPresent(membershipId, (ignored, emitters) -> {
            emitters.remove(emitter);
            return emitters.isEmpty() ? null : emitters;
        });
    }
}
