package br.com.system.repository;

import br.com.system.model.StockNotificationRecipient;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface StockNotificationRecipientRepository extends JpaRepository<StockNotificationRecipient, Long> {
    @Query("SELECT recipient FROM StockNotificationRecipient recipient " +
            "JOIN FETCH recipient.notification notification " +
            "JOIN FETCH notification.product product " +
            "WHERE recipient.membership.id = :membershipId " +
            "AND notification.company.id = :companyId " +
            "AND recipient.readAt IS NULL " +
            "ORDER BY notification.createdAt DESC")
    List<StockNotificationRecipient> findUnreadForMembership(
            @Param("membershipId") Long membershipId,
            @Param("companyId") Long companyId);

    @Query("SELECT recipient FROM StockNotificationRecipient recipient " +
            "JOIN FETCH recipient.notification notification " +
            "JOIN FETCH notification.product product " +
            "WHERE notification.id = :notificationId " +
            "AND recipient.membership.id = :membershipId " +
            "AND notification.company.id = :companyId")
    Optional<StockNotificationRecipient> findForMembership(
            @Param("notificationId") Long notificationId,
            @Param("membershipId") Long membershipId,
            @Param("companyId") Long companyId);
}
