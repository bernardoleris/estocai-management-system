package br.com.system.repository;

import br.com.system.model.StockNotification;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StockNotificationRepository extends JpaRepository<StockNotification, Long> {
}
